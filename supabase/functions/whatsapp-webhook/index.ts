// Webhook da Meta: confirma o endereço (GET) e recebe avisos de entrega (POST).
// Entregue/lida: mantém o custo. Falhou: devolve o valor ao teto da loja.
// Segredos: WHATSAPP_VERIFY_TOKEN (configuração) e WHATSAPP_APP_SECRET (assinatura).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { reportError } from "../_shared/monitor.ts";
import { parseStatuses, validSignature } from "../_shared/whatsappRules.ts";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe"
      && url.searchParams.get("hub.verify_token") === Deno.env.get("WHATSAPP_VERIFY_TOKEN")
      && !!Deno.env.get("WHATSAPP_VERIFY_TOKEN");
    return ok ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("method", { status: 405 });

  const raw = await req.text();
  if (!(await validSignature(Deno.env.get("WHATSAPP_APP_SECRET") ?? "", raw, req.headers.get("x-hub-signature-256")))) {
    return new Response("bad signature", { status: 401 });
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    for (const s of parseStatuses(JSON.parse(raw))) {
      const { error } = await admin.rpc("whatsapp_set_status", { p_id: null, p_provider_id: s.provider_id, p_status: s.status, p_error: s.error });
      if (error) throw error;
    }
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("whatsapp-webhook", e);
    await reportError(admin, "whatsapp-webhook", e);
    // 500 faz a Meta tentar de novo
    return new Response("error", { status: 500 });
  }
});
