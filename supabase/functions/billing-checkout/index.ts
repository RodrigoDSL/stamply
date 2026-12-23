import { reportError } from "../_shared/monitor.ts";
// Assinatura do Stamply no Asaas. Só o DONO da loja chama (gerente não).
// POST { action: "subscribe", plan, document } | { action: "change", plan } | { action: "cancel" } | { action: "sync" } | { action: "invoice" }
// A assinatura fica na unidade principal. Pro: preço do plano + R$ 49 por unidade extra.
// Segredos: ASAAS_API_KEY, ASAAS_ENV (sandbox | production). Nunca vão para o app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { asaasBase, firstDueDate, monthlyValue, openInvoice, PLAN_IDS, statusOnSubscribe, validDocument, type PlanId } from "../_shared/billingRules.ts";

type Body = { action?: string; plan?: string; document?: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: auth } = await asUser.auth.getUser();
    const caller = auth?.user;
    if (!caller) return json({ ok: false, message: "Faça login." }, 401);
    const { data: current } = await asUser.rpc("my_owned_restaurant_id");
    if (!current) return json({ ok: false, message: "Só o dono da loja gerencia o plano." }, 403);
    const { data: rid } = await admin.rpc("primary_restaurant_id", { p_rid: current });
    const { data: units } = await admin.rpc("unit_count", { p_rid: rid });
    const valueFor = (planId: PlanId, priceCents: number) => monthlyValue(planId, priceCents, Number(units ?? 1));

    const key = Deno.env.get("ASAAS_API_KEY");
    if (!key) return json({ ok: false, message: "Cobrança ainda não configurada." });
    const base = asaasBase(Deno.env.get("ASAAS_ENV"));
    const asaas = async (path: string, method = "GET", body?: unknown) => {
      const r = await fetch(`${base}${path}`, {
        method,
        headers: { access_token: key, "Content-Type": "application/json", "User-Agent": "Stamply" },
        body: body ? JSON.stringify(body) : undefined
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        console.error("asaas", method, path, r.status, JSON.stringify(data));
        throw new Error("asaas");
      }
      return data as Record<string, unknown>;
    };

    const b = (await req.json().catch(() => ({}))) as Body;
    const plan = PLAN_IDS.includes(b.plan as PlanId) ? (b.plan as PlanId) : null;
    const { data: sub } = await admin.from("subscriptions").select("*").eq("restaurant_id", rid).maybeSingle();
    const { data: rest } = await admin.from("restaurants").select("name").eq("id", rid).single();
    const active = sub?.asaas_subscription_id && sub.status !== "canceled";

    if (b.action === "subscribe") {
      if (!plan) return json({ ok: false, message: "Escolha um plano." }, 400);
      if (active) return json({ ok: false, message: "A loja já tem assinatura. Use trocar de plano." }, 409);
      const doc = validDocument(b.document ?? "");
      if (!doc) return json({ ok: false, message: "CPF ou CNPJ inválido." }, 400);
      const { data: p } = await admin.from("plans").select("name, price_cents").eq("id", plan).single();

      const customerId = (sub?.asaas_customer_id as string | null) ?? (await asaas("/customers", "POST", {
        name: rest?.name ?? "Restaurante", cpfCnpj: doc, email: caller.email, externalReference: rid
      })).id as string;
      const created = await asaas("/subscriptions", "POST", {
        customer: customerId, billingType: "UNDEFINED", value: valueFor(plan, p!.price_cents),
        // durante o teste (ou o período já pago), a primeira cobrança vence no fim dele
        nextDueDate: firstDueDate(sub), cycle: "MONTHLY",
        description: `Stamply ${p!.name}`, externalReference: rid
      });
      const payments = await asaas(`/subscriptions/${created.id}/payments`);
      const first = (payments.data as { invoiceUrl?: string }[] | undefined)?.[0];

      const { error } = await admin.from("subscriptions").upsert({
        restaurant_id: rid, plan, asaas_customer_id: customerId, asaas_subscription_id: created.id as string,
        status: statusOnSubscribe(sub),
        trial_ends_at: sub?.trial_ends_at ?? new Date().toISOString()
      });
      if (error) throw error;
      return json({ ok: true, invoice_url: first?.invoiceUrl ?? null });
    }

    if (b.action === "change") {
      if (!plan) return json({ ok: false, message: "Escolha um plano." }, 400);
      if (!active) return json({ ok: false, message: "A loja ainda não tem assinatura." }, 409);
      if (plan === "essencial" && Number(units ?? 1) > 1) {
        return json({ ok: false, message: "O Essencial é para uma unidade. Desative as unidades extras antes de trocar." }, 409);
      }
      const { data: p } = await admin.from("plans").select("price_cents").eq("id", plan).single();
      await asaas(`/subscriptions/${sub!.asaas_subscription_id}`, "POST", { value: valueFor(plan, p!.price_cents), updatePendingPayments: true });
      const { error } = await admin.from("subscriptions").update({ plan }).eq("restaurant_id", rid);
      if (error) throw error;
      return json({ ok: true });
    }

    if (b.action === "sync") {
      // depois de criar unidade: atualiza o valor mensal (sem assinatura ainda, nada a fazer)
      if (!active) return json({ ok: true, synced: false });
      const { data: p } = await admin.from("plans").select("price_cents").eq("id", sub!.plan).single();
      await asaas(`/subscriptions/${sub!.asaas_subscription_id}`, "POST", { value: valueFor(sub!.plan as PlanId, p!.price_cents), updatePendingPayments: true });
      return json({ ok: true, synced: true });
    }

    if (b.action === "invoice") {
      // reabre a página de pagamento (a pessoa fechou a aba, perdeu o e-mail ou está em atraso)
      if (!active) return json({ ok: false, message: "A loja não tem assinatura ativa." }, 409);
      const payments = await asaas(`/subscriptions/${sub!.asaas_subscription_id}/payments`);
      const invoice = openInvoice((payments.data ?? []) as { status?: string; dueDate?: string; invoiceUrl?: string }[]);
      return invoice ? json({ ok: true, invoice_url: invoice }) : json({ ok: false, message: "Não há fatura em aberto." });
    }

    if (b.action === "cancel") {
      if (!active) return json({ ok: false, message: "A loja não tem assinatura ativa." }, 409);
      await asaas(`/subscriptions/${sub!.asaas_subscription_id}`, "DELETE");
      const { error } = await admin.from("subscriptions").update({ status: "canceled" }).eq("restaurant_id", rid);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ ok: false, message: "Ação inválida." }, 400);
  } catch (e) {
    console.error("billing-checkout", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "billing-checkout", e);
    return json({ ok: false, message: "Não foi possível falar com a cobrança agora. Tente de novo em instantes." }, 500);
  }
});
