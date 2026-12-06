/** Regras puras do webhook do Resend (assinatura Svix e tradução dos eventos). Testadas com node --test. */

export const TOLERANCE_SECONDS = 300;

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Assinatura Svix: base64(HMAC-SHA256(segredo, `${id}.${timestamp}.${corpo}`)). */
export async function svixSign(secret: string, id: string, timestamp: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", b64ToBytes(secret.replace(/^whsec_/, "")),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return bytesToB64(new Uint8Array(sig));
}

/** Confere os cabeçalhos svix-id, svix-timestamp e svix-signature ("v1,<b64> v1,<b64>"). */
export async function verifySvix(
  secret: string | null | undefined,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  body: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > TOLERANCE_SECONDS) return false;
  let expected: string;
  try {
    expected = await svixSign(secret, id, timestamp, body);
  } catch {
    return false;
  }
  return signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    return version === "v1" && !!sig && sameText(sig, expected);
  });
}

export type EmailEvent = {
  event: "delivered" | "opened" | "bounced" | "complained";
  providerId: string;
  email: string | null;
  permanent: boolean;
  at: string | null;
};

const EVENTS: Record<string, EmailEvent["event"]> = {
  "email.delivered": "delivered",
  "email.opened": "opened",
  "email.bounced": "bounced",
  "email.complained": "complained"
};

/** Traduz o corpo do Resend; null = evento que não tratamos (responde 200 e ignora). */
export function parseEvent(payload: unknown): EmailEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as { type?: unknown; created_at?: unknown; data?: Record<string, unknown> };
  const event = typeof p.type === "string" ? EVENTS[p.type] : undefined;
  const data = p.data ?? {};
  const providerId = typeof data.email_id === "string" ? data.email_id : "";
  if (!event || !providerId) return null;
  const to = Array.isArray(data.to) ? data.to[0] : data.to;
  const bounce = data.bounce as { type?: unknown } | undefined;
  return {
    event,
    providerId,
    email: typeof to === "string" ? to.trim().toLowerCase() : null,
    // devolução temporária (caixa cheia etc.) não bloqueia o endereço
    permanent: !(typeof bounce?.type === "string" && /transient|temporary/i.test(bounce.type)),
    at: typeof p.created_at === "string" ? p.created_at : null
  };
}

/** Status só avança: enviado < entregue < aberto; devolvido e spam são finais. */
const RANK: Record<string, number> = { sent: 1, delivered: 2, opened: 3, bounced: 9, complained: 9 };
export function nextStatus(current: string, event: EmailEvent["event"]): string {
  const old = RANK[current] ?? 9;
  return old < 9 && RANK[event] > old ? event : current;
}

/** Tira da lista quem está suprimido (comparação sem maiúsculas). */
export function withoutSuppressed<T extends { email: string | null }>(list: T[], suppressed: Iterable<string>): T[] {
  const s = new Set([...suppressed].map((e) => e.toLowerCase()));
  return list.filter((x) => !x.email || !s.has(x.email.toLowerCase()));
}
