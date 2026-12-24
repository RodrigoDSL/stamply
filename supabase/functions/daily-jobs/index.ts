// Rodada diária das automações: aniversário (selos bônus), reativação e lembretes (falta 1 selo, desafio acabando).
// Chamada pelo pg_cron (ver README). Exige o cabeçalho x-cron-secret = CRON_SECRET.
// O banco (run_daily_automations) aplica as regras e grava os avisos no app; aqui só
// mandamos push e e-mail para quem aceitou receber (marketing_opt_in).
import { withoutSuppressed } from "../_shared/webhookRules.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { deliverAll, sendPush, type VapidKeys } from "../_shared/webpush.ts";
import { plan, sameSecret, type AutomationItem } from "../_shared/automationRules.ts";
import { campaignHtml, chunk } from "../_shared/campaignRules.ts";
import { alertHtml, reportError, shouldAlert, type Digest, type Status } from "../_shared/monitor.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);
  if (!sameSecret(req.headers.get("x-cron-secret"), Deno.env.get("CRON_SECRET"))) {
    return json({ ok: false, message: "Sem permissão." }, 401);
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // registra a rodada: a página /status mostra se a tarefa diária rodou e se deu certo
  const { data: run } = await admin.from("job_runs").insert({ job: "daily-jobs" }).select("id").single();
  const finish = (ok: boolean, detail: unknown) =>
    run ? admin.from("job_runs").update({ ok, detail, finished_at: new Date().toISOString() }).eq("id", run.id) : Promise.resolve();
  try {
    const body = await req.json().catch(() => ({})) as { date?: string };
    const args = body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? { p_today: body.date } : {};
    const { data, error } = await admin.rpc("run_daily_automations", args);
    if (error) throw error;
    // lembretes ("falta 1 selo", desafio acabando): depois das outras, para não falar duas vezes no mesmo dia
    const { data: reminders, error: rErr } = await admin.rpc("run_smart_reminders", args);
    if (rErr) console.error("daily-jobs run_smart_reminders", rErr);
    const items = [...((data ?? []) as AutomationItem[]), ...((reminders ?? []) as AutomationItem[])];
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
    // trial_reminders marca a loja como avisada: só chamamos quando o e-mail pode mesmo sair
    const { data: ending, error: tErr } = key && from ? await admin.rpc("trial_reminders", args) : { data: [], error: null };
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

    // selos com validade: aviso 7 dias antes e vencimento (os avisos ficam na aba Avisos do app)
    const { data: expiry, error: xErr } = await admin.rpc("expire_stamps");
    if (xErr) console.error("daily-jobs expire_stamps", xErr);

    // anti-fraude: analisa o dia anterior e avisa o dono por e-mail quando aparece alerta novo
    let fraudAlerts = 0;
    const { data: fraud, error: fErr } = await admin.rpc("run_fraud_scan", args);
    if (fErr) console.error("daily-jobs run_fraud_scan", fErr);
    const fr = fraud as { total?: number; stores?: { owner_id: string; name: string; alerts: number }[] } | null;
    fraudAlerts = fr?.total ?? 0;
    if (key && from) {
      const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
      for (const s of fr?.stores ?? []) {
        const { data: u } = await admin.auth.admin.getUserById(s.owner_id);
        if (!u?.user?.email) continue;
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from, to: [u.user.email], subject: `Stamply: ${s.alerts} ${s.alerts === 1 ? "alerta" : "alertas"} de selos em ${s.name}`,
            html: campaignHtml("Stamply", "Encontramos selos fora do padrão",
              `Ontem, em ${s.name}, alguns selos fugiram do normal (volume alto, selo de madrugada ou o mesmo cliente muitas vezes). Confira e marque cada alerta como normal ou como fraude.`,
              appUrl + "/restaurant/seguranca")
          })
        });
        if (!r.ok) console.error("daily-jobs alerta de fraude", r.status, await r.text());
      }
    }

    const summary = {
      fraud_alerts: fraudAlerts,
      trial_reminders: trialReminders,
      stamps_warned: (expiry as { warned?: number } | null)?.warned ?? 0,
      stamps_expired: (expiry as { expired?: number } | null)?.expired ?? 0,
      birthdays: items.filter((i) => i.kind === "birthday").length,
      reactivations: items.filter((i) => i.kind === "reactivation").length,
      reminders: items.filter((i) => i.kind === "reminder").length,
      pushed, emailed
    };
    await finish(true, summary);
    const alerted = await alertTeam(admin, key, from);
    await admin.rpc("prune_monitoring");
    return json({ ok: true, ...summary, alerted });
  } catch (e) {
    console.error("daily-jobs", e);
    await finish(false, { message: (e as Error)?.message ?? String(e) });
    await reportError(admin, "daily-jobs", e, "job");
    await alertTeam(admin, Deno.env.get("RESEND_API_KEY"), Deno.env.get("RESEND_FROM")).catch(() => false);
    return json({ ok: false, message: "Falha na rodada diária." }, 500);
  }
});

// Avisa o time (ALERT_EMAIL) quando a plataforma não está bem ou quando houve muitos erros no dia.
// deno-lint-ignore no-explicit-any
async function alertTeam(admin: any, key: string | undefined, from: string | undefined): Promise<boolean> {
  const to = Deno.env.get("ALERT_EMAIL");
  if (!to || !key || !from) return false;
  const { data: status } = await admin.rpc("platform_status");
  if (!status || !shouldAlert(status as Status)) return false;
  const { data: digest } = await admin.rpc("error_digest", { p_hours: 24 });
  const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to: to.split(",").map((x) => x.trim()).filter(Boolean),
      subject: `Stamply: alerta (${(status as Status).status})`,
      html: alertHtml(status as Status, (digest ?? []) as Digest, appUrl)
    })
  });
  if (!r.ok) console.error("daily-jobs alerta", r.status, await r.text());
  return r.ok;
}
