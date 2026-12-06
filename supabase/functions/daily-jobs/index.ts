// Rodada diária das automações: aniversário (selos bônus) e reativação de clientes inativos.
// Chamada pelo pg_cron (ver README). Exige o cabeçalho x-cron-secret = CRON_SECRET.
// O banco (run_daily_automations) aplica as regras e grava os avisos no app; aqui só
// mandamos push e e-mail para quem aceitou receber (marketing_opt_in).
import { withoutSuppressed } from "../_shared/webhookRules.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { deliverAll, sendPush, type VapidKeys } from "../_shared/webpush.ts";
import { plan, sameSecret, type AutomationItem } from "../_shared/automationRules.ts";
import { campaignHtml, chunk } from "../_shared/campaignRules.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);
  if (!sameSecret(req.headers.get("x-cron-secret"), Deno.env.get("CRON_SECRET"))) {
    return json({ ok: false, message: "Sem permissão." }, 401);
  }
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({})) as { date?: string };
    const args = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? { p_today: body.date } : {};
    const { data, error } = await admin.rpc("run_daily_automations", args);
    if (error) throw error;
    const items = (data ?? []) as AutomationItem[];
    const todo = plan(items);

    // push
    let pushed = 0;
    const keys: VapidKeys = { publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "", privateKey: Deno.env.get("VAPID_PRIVATE_KEY") ?? "" };
    const subject = Deno.env.get("VAPID_SUBJECT") ?? "";
    if (keys.publicKey && keys.privateKey && subject && todo.push.length) {
      const ids = [...new Set(todo.push.map((i) => i.customer_id))];
      const { data: subs } = await admin.from("push_subscriptions").select("id, customer_id, endpoint, p256dh, auth").in("customer_id", ids);
      for (const item of todo.push) {
        const mine = (subs ?? []).filter((s) => s.customer_id === item.customer_id);
        const res = await deliverAll(mine, (s) => sendPush(s, { title: item.title, body: item.body, url: item.url, tag: `stamply-${item.restaurant_id}` }, keys, subject));
        pushed += res.sent;
        if (res.removed.length) await admin.from("push_subscriptions").delete().in("id", res.removed);
      }
    }

    // e-mail (reativação, se a loja ligou)
    let emailed = 0;
    const key = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM");
    if (key && from && todo.email.length) {
      const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
      const withEmail: { to: string; item: AutomationItem }[] = [];
      for (const item of todo.email) {
        const { data: u } = await admin.auth.admin.getUserById(item.customer_id);
        if (u?.user?.email) withEmail.push({ to: u.user.email, item });
      }
      // quem devolveu de vez ou marcou como spam não recebe mais e-mail
      const { data: sup } = withEmail.length
        ? await admin.from("email_suppressions").select("email").in("email", withEmail.map((w) => w.to.toLowerCase()))
        : { data: [] };
      const allowed = withoutSuppressed(withEmail.map((w) => ({ ...w, email: w.to })), (sup ?? []).map((s) => s.email as string));
      for (const group of chunk(allowed, 100)) {
        const r = await fetch("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(group.map(({ to, item }) => ({
            from, to: [to], subject: item.title,
            html: campaignHtml(item.title.split(":")[0], item.title, item.body, appUrl + item.url)
          })))
        });
        if (r.ok) emailed += group.length;
        else console.error("daily-jobs e-mail", r.status, await r.text());
      }
    }

    // cobrança: avisa o dono 3 dias antes do fim do teste grátis (uma vez só)
    let trialReminders = 0;
    const { data: ending, error: tErr } = await admin.rpc("trial_reminders", args);
    if (tErr) console.error("daily-jobs trial_reminders", tErr);
    if (key && from) {
      const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
      for (const t of (ending ?? []) as { owner_id: string; restaurant_name: string; trial_ends_at: string }[]) {
        const { data: u } = await admin.auth.admin.getUserById(t.owner_id);
        if (!u?.user?.email) continue;
        const end = new Date(t.trial_ends_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from, to: [u.user.email], subject: "Seu teste grátis do Stamply termina em breve",
            html: campaignHtml("Stamply", "Seu teste termina em breve",
              `O teste grátis de ${t.restaurant_name} termina em ${end}. Escolha um plano para continuar gerando QR e enviando campanhas. Seus clientes não perdem nenhum selo.`,
              appUrl + "/restaurant/plano")
          })
        });
        if (r.ok) trialReminders++;
        else console.error("daily-jobs lembrete", r.status, await r.text());
      }
    }

    return json({
      ok: true,
      trial_reminders: trialReminders,
      birthdays: items.filter((i) => i.kind === "birthday").length,
      reactivations: items.filter((i) => i.kind === "reactivation").length,
      pushed, emailed
    });
  } catch (e) {
    console.error("daily-jobs", e);
    return json({ ok: false, message: "Falha na rodada diária." }, 500);
  }
});
