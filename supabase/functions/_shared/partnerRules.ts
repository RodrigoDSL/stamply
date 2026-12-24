/** Regras puras da API de parceiros e dos webhooks (testadas com node --test). Só sintaxe TypeScript apagável. */

export type Route =
  | { name: "me" }
  | { name: "customers"; updatedSince: string | null; limit: number; offset: number }
  | { name: "create_sale_qr" }
  | { name: "not_found" }
  | { name: "method_not_allowed" };

/** A chave vem em "Authorization: Bearer stp_live_..." ou em "x-api-key". */
export function apiKeyFrom(headers: { get(name: string): string | null }): string | null {
  const auth = headers.get("authorization") ?? "";
  const m = /^Bearer\s+(stp_live_[a-f0-9]{64})$/i.exec(auth.trim());
  if (m) return m[1];
  const k = (headers.get("x-api-key") ?? "").trim();
  return /^stp_live_[a-f0-9]{64}$/.test(k) ? k : null;
}

const clampInt = (v: string | null, def: number, min: number, max: number) => {
  const n = v === null || v === "" ? def : Number(v);
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** Caminho depois de /partner-api, ex.: /v1/customers. */
export function route(method: string, url: URL): Route {
  const path = url.pathname.replace(/^.*\/partner-api/, "").replace(/\/+$/, "") || "/";
  if (path === "/v1/me") return method === "GET" ? { name: "me" } : { name: "method_not_allowed" };
  if (path === "/v1/customers") {
    if (method !== "GET") return { name: "method_not_allowed" };
    const since = url.searchParams.get("updated_since");
    return {
      name: "customers",
      updatedSince: since && !Number.isNaN(Date.parse(since)) ? new Date(since).toISOString() : null,
      limit: clampInt(url.searchParams.get("limit"), 100, 1, 500),
      offset: clampInt(url.searchParams.get("offset"), 0, 0, 1_000_000)
    };
  }
  if (path === "/v1/sale-qr") return method === "POST" ? { name: "create_sale_qr" } : { name: "method_not_allowed" };
  return { name: "not_found" };
}

export type SaleQrInput = { stamps: number; ttl_minutes: number; amount: number | null; note: string | null };

/** Valida o corpo do POST /v1/sale-qr. Devolve o erro em vez de lançar. */
export function parseSaleQr(body: unknown): { ok: true; value: SaleQrInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_body" };
  const b = body as Record<string, unknown>;
  const stamps = b.stamps ?? 1;
  if (!Number.isInteger(stamps) || (stamps as number) < 1 || (stamps as number) > 50) return { ok: false, error: "invalid_stamps" };
  const ttl = b.ttl_minutes ?? 10;
  if (!Number.isInteger(ttl) || (ttl as number) < 1 || (ttl as number) > 30) return { ok: false, error: "invalid_ttl" };
  const amount = b.amount ?? null;
  if (amount !== null && (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000)) {
    return { ok: false, error: "invalid_amount" };
  }
  const note = b.note ?? null;
  if (note !== null && typeof note !== "string") return { ok: false, error: "invalid_note" };
  return { ok: true, value: { stamps: stamps as number, ttl_minutes: ttl as number, amount: amount as number | null, note: note ? (note as string).slice(0, 140) : null } };
}

export const HTTP_FOR: Record<string, number> = {
  invalid_key: 401, plan_pro_required: 402, rate_limited: 429, not_found: 404, method_not_allowed: 405,
  subscription_blocked: 402
};
export const httpFor = (error: string) => HTTP_FOR[error] ?? 400;

/** Mensagem assinada: "t=<segundos>,v1=<hmac hex>" sobre "<t>.<corpo>" (mesmo formato do Stripe). */
export async function signPayload(secret: string, body: string, nowSeconds: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${nowSeconds}.${body}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `t=${nowSeconds},v1=${hex}`;
}

/** Entrega bem-sucedida = resposta 2xx. */
export const delivered = (status: number) => status >= 200 && status < 300;
