/**
 * Web Push sem dependências: só WebCrypto (funciona no Deno das Edge Functions e no Node dos testes).
 *
 * - VAPID (RFC 8292): JWT ES256 assinado com a chave privada do Stamply.
 * - Criptografia do conteúdo (RFC 8291 + RFC 8188, "aes128gcm").
 *
 * Formato das chaves (o mesmo da biblioteca web-push):
 *   VAPID_PUBLIC_KEY  = base64url do ponto P-256 não comprimido (65 bytes)
 *   VAPID_PRIVATE_KEY = base64url do escalar privado "d" (32 bytes)
 * A chave privada só existe nos secrets do Supabase; nunca no app nem no código.
 *
 * Só sintaxe TypeScript apagável, para rodar com node --experimental-strip-types.
 */

import { isGoneStatus } from "./pushRules.ts";

/** Bytes com ArrayBuffer comum (o que o WebCrypto e o fetch aceitam no TS 5.7+). */
export type Bytes = Uint8Array<ArrayBuffer>;

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

export type VapidKeys = { publicKey: string; privateKey: string };
export type PushTarget = { endpoint: string; p256dh: string; auth: string };

// ---------- base64url ---------------------------------------------------
export function b64urlEncode(bytes: Bytes): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(s: string): Bytes {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const concat = (...parts: Bytes[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

// ---------- Chaves VAPID -------------------------------------------------
export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = (await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const jwk = await subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: b64urlEncode(pub), privateKey: jwk.d as string };
}

async function importVapidPrivate(keys: VapidKeys): Promise<CryptoKey> {
  const pub = b64urlDecode(keys.publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID_PUBLIC_KEY inválida");
  const jwk = {
    kty: "EC", crv: "P-256", ext: false,
    x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), d: keys.privateKey
  };
  return subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** Valor do cabeçalho Authorization: "vapid t=<JWT>, k=<chave pública>". Validade de 12 h. */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, subject: string, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: subject })));
  const key = await importVapidPrivate(keys);
  // WebCrypto já devolve a assinatura em r||s (64 bytes), o formato do JWS
  const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${header}.${claims}`)));
  return `vapid t=${header}.${claims}.${b64urlEncode(sig)}, k=${keys.publicKey}`;
}

// ---------- Criptografia do conteúdo (aes128gcm) --------------------------
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bits: number): Promise<Bytes> {
  const key = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bits));
}

/**
 * Corpo da requisição de push: salt(16) | rs(4) | idlen(1) | chave pública efêmera(65) | texto cifrado.
 * Um único registro (conteúdo de aviso é pequeno), terminado pelo delimitador 0x02.
 */
export async function encryptPayload(p256dh: string, authSecret: string, payload: Bytes): Promise<Bytes> {
  const uaPublic = b64urlDecode(p256dh);
  const auth = b64urlDecode(authSecret);
  if (uaPublic.length !== 65 || auth.length !== 16) throw new Error("assinatura de push com chaves inválidas");
  if (payload.length > 3800) throw new Error("conteúdo do push grande demais");

  const as = (await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await subtle.exportKey("raw", as.publicKey));
  const uaKey = await subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));

  const ikm = await hkdf(auth, ecdh, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 256);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 128);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 96);

  const aes = await subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(payload, new Uint8Array([2]))));

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** Envia um push e devolve o status HTTP do serviço do navegador (201 = aceito). */
export async function sendPush(
  target: PushTarget, payload: object, keys: VapidKeys, subject: string,
  fetchFn: typeof fetch = fetch
): Promise<number> {
  const body = await encryptPayload(target.p256dh, target.auth, enc.encode(JSON.stringify(payload)));
  const res = await fetchFn(target.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(target.endpoint, keys, subject),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(24 * 3600),
      Urgency: "normal"
    },
    body
  });
  return res.status;
}

/**
 * Envia para todas as assinaturas, uma falha não para as outras.
 * 404/410 = assinatura expirada: entra em `removed` para ser apagada.
 */
export async function deliverAll<T extends { id: string }>(
  subs: readonly T[], sendOne: (s: T) => Promise<number>
): Promise<{ sent: number; removed: string[]; failed: number; sentIds: string[] }> {
  const removed: string[] = [];
  const sentIds: string[] = [];
  let failed = 0;
  const results = await Promise.allSettled(subs.map((s) => sendOne(s)));
  results.forEach((r, i) => {
    const id = subs[i].id;
    if (r.status === "rejected") failed++;
    else if (isGoneStatus(r.value)) removed.push(id);
    else if (r.value >= 200 && r.value < 300) sentIds.push(id);
    else failed++;
  });
  return { sent: sentIds.length, removed, failed, sentIds };
}
