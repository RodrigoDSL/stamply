import { reportError } from "../_shared/monitor.ts";
// Envia uma campanha para clientes que aceitaram receber ofertas e marca como enviada:
// - email: pelo Resend, mais o aviso no app;
// - push: aviso no app para todos do público, mais a notificação no celular (plano Pro).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { withoutSuppressed } from "../_shared/webhookRules.ts";
import { campaignHtml, chunk, deliveryRows, emailRecipients, type DeliveryRow } from "../_shared/campaignRules.ts";
import { campaignPushTargets } from "../_shared/pushRules.ts";
import { deliverAll, sendPush, type VapidKeys } from "../_shared/webpush.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });
    const { campaign_id } = await req.json();
    const { data: c } = await supabase.from("campaigns").select("*").eq("id", campaign_id).maybeSingle();
    if (!c) return json({ ok: false, message: "Campanha não encontrada." }, 404);
    if (c.status === "sent") return json({ ok: false, message: "Esta campanha já foi enviada." });
    if (c.channel === "push") return await pushCampaign(supabase, c);
    if (c.channel !== "email") return json({ ok: false, message: "Esta campanha não é de e-mail." });

    const admin0 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: pro } = await admin0.rpc("restaurant_can", { p_rid: c.restaurant_id, p_feature: "pro" });
    if (!pro) return json({ ok: false, message: "Campanha por e-mail faz parte do plano Pro. Veja em Plano." });

    const key = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM");
    if (!key || !from) return json({ ok: false, message: "E-mail não configurado: defina RESEND_API_KEY e RESEND_FROM nas funções do Supabase." });

    const { data: rest } = await supabase.from("restaurants").select("name").eq("id", c.restaurant_id).single();
    const { data: audience, error } = await supabase.rpc("campaign_audience", { p_audience: c.audience });
    if (error) throw error;
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const optIn = emailRecipients(audience as { customer_id: string; email: string | null; marketing_opt_in: boolean | null }[]);
    // quem devolveu de vez ou marcou como spam não recebe mais e-mail (o aviso no app continua)
    const { data: sup } = optIn.length
      ? await admin.from("email_suppressions").select("email").in("email", optIn.map((a) => a.email.toLowerCase()))
      : { data: [] };
    const to = withoutSuppressed(optIn, (sup ?? []).map((s) => s.email as string));
    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
    const body = campaignHtml(rest?.name ?? "Stamply", c.title, c.message, appUrl);

    // status por destinatário (gravado com a chave de serviço: o dono só lê, não escreve)
    const rows: DeliveryRow[] = [];
    for (const group of chunk(to, 100)) {
      const batch = group.map((a) => ({ from, to: [a.email], subject: `${rest?.name}: ${c.title}`, html: body }));
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(batch)
      });
      const payload = await r.json().catch(() => null);
      rows.push(...deliveryRows(c.id, group, r.ok, payload, r.ok ? null : `HTTP ${r.status}`));
    }
    const sent = rows.filter((x) => x.status === "sent").length;
    const failed = rows.length - sent;
    if (rows.length) {
      const { error: dErr } = await admin.from("campaign_deliveries").upsert(rows, { onConflict: "campaign_id,customer_id,channel" });
      if (dErr) console.error("send-campaign deliveries", dErr);
    }
    await admin.from("campaigns").update({ email_sent: sent, email_failed: failed }).eq("id", c.id);
    if (to.length && sent === 0) return json({ ok: false, message: "O provedor de e-mail recusou o envio. Nada foi marcado como enviado." });

    const { data: d } = await supabase.rpc("dispatch_campaign", { p_campaign_id: c.id });
    return json({ ok: true, sent, failed, in_app: d?.recipients ?? 0 });
  } catch (e) {
    console.error("send-campaign", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "send-campaign", e);
    return json({ ok: false, message: (e as Error).message ?? "Erro inesperado." });
  }
});

// deno-lint-ignore no-explicit-any
async function pushCampaign(supabase: any, c: any): Promise<Response> {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: pro } = await admin.rpc("restaurant_can", { p_rid: c.restaurant_id, p_feature: "pro" });
  // sem o Pro a campanha sai só dentro do app: quem envia é o painel, como antes
  if (!pro) return json({ ok: false, code: "in_app_only", message: "Notificação no celular faz parte do plano Pro." });

  const { data: rest } = await admin.from("restaurants").select("name, slug, timezone").eq("id", c.restaurant_id).single();
  // o público e os avisos recentes são lidos ANTES do envio, que também grava avisos
  const audience: { customer_id: string; marketing_opt_in: boolean | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("campaign_audience", { p_audience: c.audience }).order("customer_id").range(from, from + 999);
    if (error) throw error;
    audience.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const recent: { customer_id: string; created_at: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("notifications").select("customer_id, created_at")
      .eq("restaurant_id", c.restaurant_id).gte("created_at", since).order("id").range(from, from + 999);
    if (error) throw error;
    recent.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const targets = campaignPushTargets(audience, recent, new Date(), rest?.timezone || "America/Sao_Paulo");

  // marca como enviada com trava no banco: um segundo clique não manda de novo
  const { data: d, error: dErr } = await supabase.rpc("dispatch_campaign", { p_campaign_id: c.id });
  if (dErr) throw dErr;
  if (!d?.ok) return json({ ok: false, message: d?.error === "already_used" ? "Esta campanha já foi enviada." : "Campanha não encontrada." });

  // daqui em diante a campanha já saiu no app: falha no push não pode virar erro de envio
  let pushed = 0;
  try {
    const keys: VapidKeys = { publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "", privateKey: Deno.env.get("VAPID_PRIVATE_KEY") ?? "" };
    const subject = Deno.env.get("VAPID_SUBJECT") ?? "";
    if (keys.publicKey && keys.privateKey && subject) {
      const payload = { title: `${rest?.name}: ${c.title}`, body: c.message, url: `/app/loja/${rest?.slug}`, tag: `stamply-${c.restaurant_id}` };
      for (const ids of chunk(targets, 100)) {
        const { data: subs, error } = await admin.from("push_subscriptions").select("id, customer_id, endpoint, p256dh, auth").in("customer_id", ids);
        if (error) throw error;
        const res = await deliverAll(subs ?? [], (s) => sendPush(s, payload, keys, subject));
        const got = new Set(res.sentIds);
        // conta clientes, não aparelhos
        pushed += new Set((subs ?? []).filter((s) => got.has(s.id)).map((s) => s.customer_id)).size;
        if (res.removed.length) await admin.from("push_subscriptions").delete().in("id", res.removed);
      }
    }
  } catch (e) {
    console.error("send-campaign push", e);
    await reportError(admin, "send-campaign", e);
  }
  return json({ ok: true, in_app: d.recipients ?? 0, pushed });
}
