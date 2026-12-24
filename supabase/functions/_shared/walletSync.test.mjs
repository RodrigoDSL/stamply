// Rodar: npm test. O Google é simulado: nenhum pedido sai daqui.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLoyaltyObject } from "./walletRules.ts";
import { patchAll, patchLoyaltyObject, summary } from "./walletSync.ts";

const obj = (n = 1, token = "a".repeat(32)) => buildLoyaltyObject({
  issuer: "333", customerId: `c${n}`, store: { id: "r1", slug: "s", name: "S", logo_url: null },
  balance: 3, goal: 10, nextRewardName: "Café", card: { token, short_code: "K7M2P9Q" },
});
const google = (...statuses) => {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, ...init, body: JSON.parse(init.body) });
    const s = statuses.length > 1 ? statuses.shift() : statuses[0];
    if (s === 0) throw new Error("rede");
    return new Response("{}", { status: s });
  };
  return { f, calls };
};

test("PATCH troca o QR do passe pelo código do cartão, com o código curto embaixo", async () => {
  const g = google(200);
  const r = await patchLoyaltyObject(g.f, "tok", obj());
  assert.equal(r.result, "ok");
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].method, "PATCH");
  assert.equal(g.calls[0].url, "https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/333.c1-r1");
  assert.equal(g.calls[0].headers.Authorization, "Bearer tok");
  assert.deepEqual(g.calls[0].body.barcode, { type: "QR_CODE", value: "a".repeat(32), alternateText: "K7M2P9Q" });
  assert.ok(!JSON.stringify(g.calls[0].body).includes("/app/loja/"));
});

test("passe nunca confirmado no Google (404) não é falha e não repete", async () => {
  const g = google(404);
  assert.equal((await patchLoyaltyObject(g.f, "t", obj())).result, "missing");
  assert.equal(g.calls.length, 1);
});

test("falha passageira tenta mais uma vez; recusa do Google aparece como falha", async () => {
  const a = google(503, 200);
  assert.equal((await patchLoyaltyObject(a.f, "t", obj())).result, "ok");
  const b = google(0);
  assert.equal((await patchLoyaltyObject(b.f, "t", obj())).result, "failed");
  assert.equal(b.calls.length, 2);
  const c = google(403);
  assert.deepEqual(await patchLoyaltyObject(c.f, "t", obj()), { id: "333.c1-r1", status: 403, result: "failed" });
  assert.equal(c.calls.length, 1);
});

test("lote: atualiza todos e conta o que faltou", async () => {
  const f = async (url) => new Response("{}", { status: url.endsWith(".c3-r1") ? 400 : url.endsWith(".c4-r1") ? 404 : 200 });
  const rs = await patchAll(f, "t", Array.from({ length: 23 }, (_, i) => obj(i + 1)));
  assert.deepEqual(summary(rs), { updated: 21, missing: 1, failed: 1 });
});
