// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { apiKeyFrom, delivered, httpFor, parseSaleQr, route, signPayload } from "./partnerRules.ts";

const KEY = "stp_live_" + "a".repeat(64);
const h = (o) => ({ get: (n) => o[n] ?? null });

test("chave pelo Bearer ou pelo x-api-key; formato errado é ignorado", () => {
  assert.equal(apiKeyFrom(h({ authorization: `Bearer ${KEY}` })), KEY);
  assert.equal(apiKeyFrom(h({ "x-api-key": KEY })), KEY);
  assert.equal(apiKeyFrom(h({ authorization: "Bearer eyJhbGciOi" })), null);
  assert.equal(apiKeyFrom(h({ "x-api-key": "stp_live_curta" })), null);
});

test("rotas e métodos", () => {
  const u = (p) => new URL("https://x.supabase.co/functions/v1/partner-api" + p);
  assert.deepEqual(route("GET", u("/v1/me")), { name: "me" });
  assert.deepEqual(route("POST", u("/v1/me")), { name: "method_not_allowed" });
  assert.deepEqual(route("POST", u("/v1/sale-qr/")), { name: "create_sale_qr" });
  assert.deepEqual(route("GET", u("/v2/x")), { name: "not_found" });
  const c = route("GET", u("/v1/customers?limit=9999&offset=-3&updated_since=2026-12-01T00:00:00Z"));
  assert.deepEqual(c, { name: "customers", updatedSince: "2026-12-01T00:00:00.000Z", limit: 500, offset: 0 });
  assert.equal(route("GET", u("/v1/customers?updated_since=ontem")).updatedSince, null);
});

test("corpo do QR de venda", () => {
  assert.deepEqual(parseSaleQr({}), { ok: true, value: { stamps: 1, ttl_minutes: 10, amount: null, note: null } });
  assert.deepEqual(parseSaleQr({ stamps: 2, amount: 35.9, note: "Pedido 1" }).value, { stamps: 2, ttl_minutes: 10, amount: 35.9, note: "Pedido 1" });
  assert.equal(parseSaleQr({ stamps: 51 }).error, "invalid_stamps");
  assert.equal(parseSaleQr({ stamps: 1.5 }).error, "invalid_stamps");
  assert.equal(parseSaleQr({ ttl_minutes: 60 }).error, "invalid_ttl");
  assert.equal(parseSaleQr({ amount: "10" }).error, "invalid_amount");
  assert.equal(parseSaleQr(null).error, "invalid_body");
  assert.equal(parseSaleQr({ note: "x".repeat(300) }).value.note.length, 140);
});

test("códigos HTTP", () => {
  assert.equal(httpFor("invalid_key"), 401);
  assert.equal(httpFor("rate_limited"), 429);
  assert.equal(httpFor("invalid_stamps"), 400);
});

test("assinatura confere com HMAC-SHA256 padrão", async () => {
  const sig = await signPayload("whsec_x", '{"a":1}', 1700000000);
  const expected = createHmac("sha256", "whsec_x").update('1700000000.{"a":1}').digest("hex");
  assert.equal(sig, `t=1700000000,v1=${expected}`);
});

test("só 2xx conta como entregue", () => {
  assert.equal(delivered(200), true);
  assert.equal(delivered(204), true);
  assert.equal(delivered(301), false);
  assert.equal(delivered(500), false);
});
