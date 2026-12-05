// Envia uma campanha de e-mail (via Resend) para clientes que aceitaram
// receber ofertas e marca a campanha como enviada (avisos no app incluídos).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function html(store: string, title: string, message: string, appUrl: string) {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F2F4F8;font-family:Inter,Arial,sans-serif;color:#1F2A44">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:24px;overflow:hidden">
    <tr><td style="background:#FF7A00;color:#fff;padding:24px 28px;font-size:20px;font-weight:800">${esc(store)}</td></tr>
    <tr><td style="padding:28px;border-bottom:2px dashed #E3E7EF"><h1 style="margin:0 0 12px;font-size:22px">${esc(title)}</h1>
      <p style="margin:0;font-size:16px;line-height:1.55;white-space:pre-line">${esc(message)}</p></td></tr>
    <tr><td style="padding:20px 28px"><a href="${appUrl}" style="display:inline-block;background:#1F2A44;color:#fff;text-decoration:none;padding:12px 20px;border-radius:14px;font-weight:600">Abrir o Stamply</a>
      <p style="font-size:12px;color:#6A7792;margin:16px 0 0">Você recebe este e-mail porque aceitou ofertas das lojas onde junta selos. Para parar, desative em Perfil no app.</p></td></tr>
  </table></td></tr></table></body></html>`;
}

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
    if (c.channel !== "email") return json({ ok: false, message: "Esta campanha não é de e-mail." });

    const key = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM");
    if (!key || !from) return json({ ok: false, message: "E-mail não configurado: defina RESEND_API_KEY e RESEND_FROM nas funções do Supabase." });

    const { data: rest } = await supabase.from("restaurants").select("name").eq("id", c.restaurant_id).single();
    const { data: audience, error } = await supabase.rpc("campaign_audience", { p_audience: c.audience });
    if (error) throw error;
    const to = (audience ?? []).filter((a: { email: string | null; marketing_opt_in: boolean }) => a.email && a.marketing_opt_in);
    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
    const body = html(rest?.name ?? "Stamply", c.title, c.message, appUrl);

    let sent = 0;
    for (let i = 0; i < to.length; i += 100) {
      const batch = to.slice(i, i + 100).map((a: { email: string }) => ({ from, to: [a.email], subject: `${rest?.name}: ${c.title}`, html: body }));
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(batch)
      });
      if (!r.ok) throw new Error(`Falha no provedor de e-mail (${r.status}).`);
      sent += batch.length;
    }

    const { data: d } = await supabase.rpc("dispatch_campaign", { p_campaign_id: c.id });
    return json({ ok: true, sent, in_app: d?.recipients ?? 0 });
  } catch (e) {
    console.error("send-campaign", e);
    return json({ ok: false, message: (e as Error).message ?? "Erro inesperado." });
  }
});
