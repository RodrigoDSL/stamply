// Envia a fila de webhooks aos sistemas dos parceiros. Chamada pelo pg_cron a cada minuto
// com o cabeçalho x-cron-secret = CRON_SECRET (ver README).
// Cada envio leva "Stamply-Signature: t=<seg>,v1=<HMAC-SHA256 de "<t>.<corpo>" com o segredo do endpoint>".
// Falhas voltam para a fila com espera crescente (o banco decide em webhook_result).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { sameSecret } from "../_shared/automationRules.ts";
import { delivered, signPayload } from "../_shared/partnerRules.ts";
import { reportError } from "../_shared/monitor.ts";

type Due = { id: string; url: string; secret: string; payload: Record<string, unknown>; attempts: number };

async function send(d: Due): Promise<{ ok: boolean; code: number | null; error: string | null }> {
  const body = JSON.stringify(d.payload);
  const signature = await signPayload(d.secret, body, Math.floor(Date.now() / 1000));
  try {
    const r = await fetch(d.url, {
      method: "POST",
      redirect: "manual", // não segue redirecionamento para outro endereço
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Stamply-Webhooks/1.0",
        "Stamply-Event": String(d.payload.event ?? ""),
        "Stamply-Delivery": d.id,
        "Stamply-Signature": signature
      },
      body
    });
    await r.body?.cancel();
    return { ok: delivered(r.status), code: r.status, error: delivered(r.status) ? null : `HTTP ${r.status}` };
  } catch (e) {
    return { ok: false, code: null, error: (e as Error)?.name === "TimeoutError" ? "timeout" : String((e as Error)?.message ?? e) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);
  if (!sameSecret(req.headers.get("x-cron-secret"), Deno.env.get("CRON_SECRET"))) {
    return json({ ok: false, message: "Sem permissão." }, 401);
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const { data, error } = await admin.rpc("webhooks_take", { p_limit: 100 });
    if (error) throw error;
    const due = (data ?? []) as Due[];
    let sent = 0;
    // em lotes de 10 para não segurar a função por muito tempo
    for (let i = 0; i < due.length; i += 10) {
      const batch = due.slice(i, i + 10);
      const results = await Promise.all(batch.map(send));
      await Promise.all(batch.map((d, j) => admin.rpc("webhook_result", {
        p_id: d.id, p_ok: results[j].ok, p_code: results[j].code, p_error: results[j].error
      })));
      sent += results.filter((r) => r.ok).length;
    }
    return json({ ok: true, taken: due.length, sent });
  } catch (e) {
    console.error("webhooks-dispatch", e);
    await reportError(admin, "webhooks-dispatch", e, "job").catch(() => undefined);
    return json({ ok: false, message: "Falha ao enviar webhooks." }, 500);
  }
});
