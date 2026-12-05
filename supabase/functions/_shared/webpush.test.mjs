// Rodar: node --experimental-strip-types --test supabase/functions/_shared/webpush.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  b64urlDecode, b64urlEncode, deliverAll, encryptPayload, generateVapidKeys, vapidAuthorization
} from "./webpush.ts";
import { alreadySentToday, canRestaurantMessage, isGoneStatus } from "./pushRules.ts";

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

test("base64url ida e volta, sem '=' e sem '+/'", () => {
  const bytes = new Uint8Array([251, 255, 0, 1, 2, 62, 63]);
  const s = b64urlEncode(bytes);
  assert.doesNotMatch(s, /[=+/]/);
  assert.deepEqual(b64urlDecode(s), bytes);
});

test("chaves VAPID: pública é ponto P-256 não comprimido (65 bytes, 0x04), privada tem 32 bytes", async () => {
  const k = await generateVapidKeys();
  const pub = b64urlDecode(k.publicKey);
  assert.equal(pub.length, 65);
  assert.equal(pub[0], 4);
  assert.equal(b64urlDecode(k.privateKey).length, 32);
});

test("cabeçalho VAPID: JWT ES256 com aud = origem do endpoint, exp em até 24h, assinatura válida", async () => {
  const k = await generateVapidKeys();
  const now = 1_800_000_000;
  const h = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc123", k, "mailto:contato@stamply.app", now);
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.ok(m, h);
  assert.equal(m[2], k.publicKey);
  const [hd, pl, sig] = m[1].split(".");
  assert.deepEqual(JSON.parse(new TextDecoder().decode(b64urlDecode(hd))), { typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(pl)));
  assert.equal(claims.aud, "https://fcm.googleapis.com");
  assert.equal(claims.sub, "mailto:contato@stamply.app");
  assert.ok(claims.exp > now && claims.exp <= now + 24 * 3600);
  const pubKey = await subtle.importKey("raw", b64urlDecode(k.publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, b64urlDecode(sig), enc.encode(`${hd}.${pl}`));
  assert.equal(ok, true);
});

// Lado do navegador (RFC 8291), escrito à parte para conferir a criptografia do servidor.
async function decryptAsBrowser(body, ua, authSecret) {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const asKey = await subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
  const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey));
  const hkdf = async (saltB, ikm, info, bits) => {
    const key = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: saltB, info }, key, bits));
  };
  const keyInfo = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...asPublic]);
  const ikm = await hkdf(authSecret, ecdh, keyInfo, 256);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 128);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 96);
  const aes = await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce }, aes, ciphertext));
  return { rs, idlen, asPublic, plain };
}

test("criptografia aes128gcm: o navegador consegue abrir e o cabeçalho segue a RFC 8188", async () => {
  const ua = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey));
  const authSecret = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const payload = JSON.stringify({ title: "Prêmio liberado!", body: "Café grátis ☕", url: "/app/selos" });

  const body = await encryptPayload(b64urlEncode(uaPublic), b64urlEncode(authSecret), enc.encode(payload));
  const out = await decryptAsBrowser(body, ua, authSecret);

  assert.equal(out.rs, 4096);
  assert.equal(out.idlen, 65);
  assert.equal(out.asPublic[0], 4);
  assert.equal(out.plain[out.plain.length - 1], 2, "último registro termina com o delimitador 0x02");
  assert.equal(new TextDecoder().decode(out.plain.slice(0, -1)), payload);
});

test("cada envio usa chave e salt novos", async () => {
  const ua = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const p = b64urlEncode(new Uint8Array(await subtle.exportKey("raw", ua.publicKey)));
  const a = b64urlEncode(new Uint8Array(16));
  const one = await encryptPayload(p, a, enc.encode("x"));
  const two = await encryptPayload(p, a, enc.encode("x"));
  assert.notDeepEqual(one.slice(0, 86), two.slice(0, 86));
});

// Review Focus 4: assinatura expirada (404/410) é removida sem derrubar os demais
test("deliverAll: 404/410 removem a assinatura, erro de um não para os outros", async () => {
  const subs = [{ id: "ok" }, { id: "gone" }, { id: "notfound" }, { id: "500" }, { id: "boom" }, { id: "ok2" }];
  const status = { ok: 201, gone: 410, notfound: 404, 500: 500, ok2: 201 };
  const res = await deliverAll(subs, async (s) => {
    if (s.id === "boom") throw new Error("rede caiu");
    return status[s.id];
  });
  assert.deepEqual(res, { sent: 2, removed: ["gone", "notfound"], failed: 2, sentIds: ["ok", "ok2"] });
});

test("isGoneStatus só para 404 e 410", () => {
  assert.equal(isGoneStatus(404), true);
  assert.equal(isGoneStatus(410), true);
  for (const s of [200, 201, 400, 401, 403, 413, 429, 500]) assert.equal(isGoneStatus(s), false);
});

// Limite: no máximo 1 push por cliente por restaurante por dia (dia no fuso da loja)
test("limite diário: aviso de hoje bloqueia, de ontem não (no fuso da loja)", () => {
  const SP = "America/Sao_Paulo";
  const now = new Date("2026-12-07T13:00:00Z"); // seg 10:00 em SP
  assert.equal(alreadySentToday([], now, SP), false);
  assert.equal(alreadySentToday(["2026-12-07T11:00:00Z"], now, SP), true); // seg 08:00 em SP
  // dom 23:00 em SP = seg 02:00 UTC: em UTC seria "hoje", mas na loja foi ontem
  assert.equal(alreadySentToday(["2026-12-07T02:00:00Z"], now, SP), false);
  assert.equal(alreadySentToday(["2026-12-07T02:00:00Z"], now, "UTC"), true);
});

test("limite diário: datas inválidas são ignoradas", () => {
  assert.equal(alreadySentToday(["não é data", ""], new Date("2026-12-07T13:00:00Z"), "America/Sao_Paulo"), false);
});

test("restaurante só manda aviso a quem aceitou receber e tem saldo na marca", () => {
  assert.equal(canRestaurantMessage({ optIn: true, hasBalance: true }), true);
  assert.equal(canRestaurantMessage({ optIn: false, hasBalance: true }), false);
  assert.equal(canRestaurantMessage({ optIn: null, hasBalance: true }), false);
  assert.equal(canRestaurantMessage({ optIn: true, hasBalance: false }), false);
});
