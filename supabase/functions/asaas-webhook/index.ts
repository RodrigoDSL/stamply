import { reportError } from "../_shared/monitor.ts";
// Recebe os avisos de pagamento do Asaas (pagamento recebido/confirmado, assinatura removida).
// Sem JWT: a autenticação é o cabeçalho asaas-access-token = ASAAS_WEBHOOK_TOKEN,
// o mesmo token cadastrado no painel do Asaas ao criar o webhook.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { json } from "../_shared/cors.ts";
import { parseAsaasEvent, sameToken } from "../_shared/billingRules.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  if (!sameToken(req.headers.get("asaas-access-token"), Deno.env.get("ASAAS_WEBHOOK_TOKEN"))) {
    return json({ ok: false }, 401);
  }
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const ev = parseAsaasEvent(payload);
  if (!ev) return json({ ok: true, ignored: true });

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.rpc("apply_billing_event", {
      p_event_id: ev.id, p_event: ev.event, p_subscription_id: ev.subscriptionId,
      p_due_date: ev.dueDate, p_payload: payload
    });
    if (error) throw error;
    return json(data ?? { ok: true });
  } catch (e) {
    console.error("asaas-webhook", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "asaas-webhook", e);
    // 500 faz o Asaas tentar de novo mais tarde
    return json({ ok: false }, 500);
  }
});
