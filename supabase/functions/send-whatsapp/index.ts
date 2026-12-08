// Envia uma campanha por WhatsApp pela API oficial (Meta), respeitando o teto de gasto do mês da loja.
// Só para quem aceitou ofertas e tem celular. Cada mensagem reserva o preço; falha devolve o valor.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { reportError } from "../_shared/monitor.ts";
import { normalizePhoneBR, templatePayload } from "../_shared/whatsappRules.ts";

const GRAPH = "https://graph.facebook.com/v21.0";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });
    const { campaign_id } = await req.json();
    const { data: c } = await supabase.from("campaigns").select("*").eq("id", campaign_id).maybeSingle();
    if (!c) return json({ ok: false, message: "Campanha não encontrada." }, 404);
    if (c.status === "sent") return json({ ok: false, message: "Esta campanha já foi enviada." });
    if (c.channel !== "whatsapp") return json({ ok: false, message: "Esta campanha não é de WhatsApp." });

    const { data: pro } = await admin.rpc("restaurant_can", { p_rid: c.restaurant_id, p_feature: "pro" });
    if (!pro) return json({ ok: false, message: "WhatsApp automático faz parte do plano Pro. Veja em Plano." });

    const token = Deno.env.get("WHATSAPP_TOKEN");
    const phoneId = Deno.env.get("WHATSAPP_PHONE_ID");
    const template = Deno.env.get("WHATSAPP_TEMPLATE");
    const lang = Deno.env.get("WHATSAPP_TEMPLATE_LANG") ?? "pt_BR";
    if (!token || !phoneId || !template) {
      return json({ ok: false, message: "WhatsApp automático ainda não configurado na plataforma. Use o envio manual." });
    }

    const { data: rest } = await supabase.from("restaurants").select("name, whatsapp_monthly_cap_cents").eq("id", c.restaurant_id).single();
    if (!rest?.whatsapp_monthly_cap_cents) {
      return json({ ok: false, message: "Defina um limite de gasto mensal para ligar o envio automático." });
    }
    const { data: audience, error } = await supabase.rpc("campaign_audience", { p_audience: c.audience });
    if (error) throw error;
    const people = (audience as { customer_id: string; phone: string | null; marketing_opt_in: boolean }[])
      .filter((a) => a.marketing_opt_in)
      .map((a) => ({ id: a.customer_id, phone: normalizePhoneBR(a.phone) }))
      .filter((a): a is { id: string; phone: string } => !!a.phone);
    if (!people.length) return json({ ok: false, message: "Ninguém deste público tem celular válido e consentimento." });

    const { data: reserved, error: rErr } = await admin.rpc("whatsapp_reserve", {
      p_campaign: c.id, p_customers: people.map((p) => p.id), p_phones: people.map((p) => p.phone)
    });
    if (rErr) throw rErr;
    const rows = (reserved ?? []) as { id: string; customer_id: string; phone: string }[];
    if (!rows.length) return json({ ok: false, message: "Limite de gasto do mês atingido. Aumente o limite ou espere o próximo mês." });

    let sent = 0;
    let failed = 0;
    for (const r of rows) {
      const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(templatePayload(r.phone, template, lang, rest.name, c.title, c.message))
      });
      const payload = await res.json().catch(() => null) as { messages?: { id: string }[]; error?: { message?: string; code?: number } } | null;
      const wamid = payload?.messages?.[0]?.id ?? null;
      if (res.ok && wamid) {
        sent++;
        await admin.rpc("whatsapp_set_status", { p_id: r.id, p_provider_id: wamid, p_status: "sent" });
      } else {
        failed++;
        await admin.rpc("whatsapp_set_status", {
          p_id: r.id, p_provider_id: null, p_status: "failed",
          p_error: `HTTP ${res.status} ${payload?.error?.code ?? ""} ${payload?.error?.message ?? ""}`.trim()
        });
      }
    }
    const skipped = people.length - rows.length;
    if (sent === 0) return json({ ok: false, message: "O WhatsApp recusou o envio. Nada foi cobrado e a campanha não foi marcada como enviada." });

    const { data: d } = await supabase.rpc("dispatch_campaign", { p_campaign_id: c.id });
    return json({ ok: true, sent, failed, skipped_budget: skipped, in_app: d?.recipients ?? 0 });
  } catch (e) {
    console.error("send-whatsapp", e);
    await reportError(admin, "send-whatsapp", e);
    return json({ ok: false, message: (e as Error).message ?? "Erro inesperado." });
  }
});
