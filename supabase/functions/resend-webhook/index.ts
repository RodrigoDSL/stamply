import { reportError } from "../_shared/monitor.ts";
// Recebe os eventos de e-mail do Resend (entregue, aberto, devolvido, spam).
// Sem JWT: a autenticação é a assinatura Svix com RESEND_WEBHOOK_SECRET.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { json } from "../_shared/cors.ts";
import { parseEvent, verifySvix } from "../_shared/webhookRules.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  const body = await req.text();
  const valid = await verifySvix(Deno.env.get("RESEND_WEBHOOK_SECRET"), {
    id: req.headers.get("svix-id"),
    timestamp: req.headers.get("svix-timestamp"),
    signature: req.headers.get("svix-signature")
  }, body);
  if (!valid) return json({ ok: false }, 401);

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return json({ ok: false }, 400);
  }
  const ev = parseEvent(payload);
  if (!ev) return json({ ok: true, ignored: true });

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.rpc("apply_email_event", {
      p_provider_id: ev.providerId, p_event: ev.event, p_at: ev.at ?? new Date().toISOString(),
      p_email: ev.email, p_permanent: ev.permanent
    });
    if (error) throw error;
    return json(data ?? { ok: true });
  } catch (e) {
    console.error("resend-webhook", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "resend-webhook", e);
    // 500 faz o Resend tentar de novo mais tarde
    return json({ ok: false }, 500);
  }
});
