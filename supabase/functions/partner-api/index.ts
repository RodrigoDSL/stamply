// API para o sistema do parceiro (PDV, ERP, site). Autenticada pela chave da loja, não por JWT.
//   GET  /v1/me                       dados da loja
//   GET  /v1/customers?updated_since&limit&offset   clientes e saldos (contato só de quem aceitou)
//   POST /v1/sale-qr {stamps, ttl_minutes, amount, note}   QR de venda para imprimir no cupom
// Limite: 120 chamadas por minuto por chave. Só no plano Pro.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { apiKeyFrom, httpFor, parseSaleQr, route } from "../_shared/partnerRules.ts";
import { reportError } from "../_shared/monitor.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-api-key, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS"
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (error: string, status = httpFor(error)) => reply({ ok: false, error }, status);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const r = route(req.method, new URL(req.url));
  if (r.name === "not_found" || r.name === "method_not_allowed") return fail(r.name);

  const key = apiKeyFrom(req.headers);
  if (!key) return fail("invalid_key");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const { data: auth, error: aErr } = await admin.rpc("api_authenticate", { p_key: key });
    if (aErr) throw aErr;
    if (!auth?.ok) return fail(auth?.error ?? "invalid_key");
    const rid = auth.restaurant_id as string;

    if (r.name === "me") {
      const { data, error } = await admin.from("restaurants").select("id, name, slug, city, category, timezone").eq("id", rid).single();
      if (error) throw error;
      return reply({ ok: true, restaurant: data });
    }

    if (r.name === "customers") {
      const { data, error } = await admin.rpc("api_customers", {
        p_rid: rid, p_updated_since: r.updatedSince, p_limit: r.limit, p_offset: r.offset
      });
      if (error) throw error;
      const rows = (data ?? []) as unknown[];
      return reply({ ok: true, customers: rows, next_offset: rows.length === r.limit ? r.offset + r.limit : null });
    }

    // create_sale_qr
    const parsed = parseSaleQr(await req.json().catch(() => null));
    if (!parsed.ok) return fail(parsed.error);
    const { data, error } = await admin.rpc("api_create_sale_qr", {
      p_rid: rid, p_stamps: parsed.value.stamps, p_ttl_minutes: parsed.value.ttl_minutes,
      p_amount: parsed.value.amount, p_note: parsed.value.note
    });
    if (error) {
      if (/subscription_blocked/.test(error.message)) return fail("subscription_blocked");
      throw error;
    }
    if (!data?.ok) return fail(data?.error ?? "invalid_request");
    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
    return reply({ ok: true, ...data, url: `${appUrl}/scan?c=${encodeURIComponent(data.token)}` }, 201);
  } catch (e) {
    console.error("partner-api", e);
    await reportError(admin, "partner-api", e, "function").catch(() => undefined);
    return fail("internal_error", 500);
  }
});
