// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { objectId, classId, buildLoyaltyObject, buildLoyaltyClass, saveJwtClaims, walletGoal } from "./walletRules.ts";

const store = { id: "r1", slug: "cafe-sao", name: "Café ☕ São", logo_url: null };
const base = { issuer: "333", customerId: "c-9", store, balance: 3, goal: 5, nextRewardName: "Café grátis", appUrl: "https://stamply.app" };

test("ids: só caracteres aceitos pelo Google, estáveis", () => {
  assert.equal(objectId("333", "a b/c", "r#1"), "333.abc-r1");
  assert.equal(objectId("333", "c-9", "r1"), objectId("333", "c-9", "r1"));
  assert.equal(classId("333", "r1"), "333.loja-r1");
});

test("objeto mostra X de Y selos, prêmio e link da loja", () => {
  const o = buildLoyaltyObject(base);
  assert.equal(o.id, "333.c-9-r1");
  assert.equal(o.classId, "333.loja-r1");
  assert.equal(o.state, "ACTIVE");
  assert.equal(o.loyaltyPoints.balance.string, "3 de 5 selos");
  assert.equal(o.textModulesData[0].body, "Café grátis");
  assert.deepEqual(o.barcode, { type: "QR_CODE", value: "https://stamply.app/app/loja/cafe-sao" });
});

test("com código do cartão, o QR leva ?cartao= para o caixa reconhecer o cliente", () => {
  const o = buildLoyaltyObject({ ...base, cardCode: "ab12" });
  assert.equal(o.barcode.value, "https://stamply.app/app/loja/cafe-sao?cartao=ab12");
});

test("sem selos e sem prêmio ativo", () => {
  const o = buildLoyaltyObject({ ...base, balance: 0, goal: 10, nextRewardName: null });
  assert.equal(o.loyaltyPoints.balance.string, "0 de 10 selos");
  assert.equal(o.textModulesData[0].body, "Sem prêmio ativo");
});

test("classe usa nome da loja com acento e emoji", () => {
  const c = buildLoyaltyClass({ issuer: "333", store, appUrl: "https://stamply.app" });
  assert.equal(c.programName, "Café ☕ São");
  assert.equal(c.issuerName, "Stamply");
  assert.equal(c.hexBackgroundColor, "#1F2A44");
  assert.equal(c.programLogo.sourceUri.uri, "https://stamply.app/icons/icon-512.png");
  const c2 = buildLoyaltyClass({ issuer: "333", store: { ...store, logo_url: "https://x/l.png" }, appUrl: "https://stamply.app" });
  assert.equal(c2.programLogo.sourceUri.uri, "https://x/l.png");
});

test("claims do JWT de salvar", () => {
  const c = saveJwtClaims("sa@x.iam", "https://stamply.app", { id: "k" }, { id: "o" }, 100);
  assert.equal(c.aud, "google");
  assert.equal(c.typ, "savetowallet");
  assert.equal(c.iat, 100);
  assert.deepEqual(c.origins, ["https://stamply.app"]);
  assert.deepEqual(c.payload.loyaltyObjects, [{ id: "o" }]);
});

test("meta: próximo prêmio, senão maior desbloqueado, senão cartela", () => {
  assert.equal(walletGoal(3, [{ stamps_cost: 5 }, { stamps_cost: 8 }], 10), 5);
  assert.equal(walletGoal(9, [{ stamps_cost: 5 }, { stamps_cost: 8 }], 10), 8);
  assert.equal(walletGoal(0, [], 0), 10);
});

import { parseWalletInput } from "./walletRules.ts";
test("entrada da função: action e restaurant_id", () => {
  assert.deepEqual(parseWalletInput({ action: "save", restaurant_id: "r1" }), { action: "save", restaurantId: "r1" });
  assert.deepEqual(parseWalletInput({ action: "sync", restaurant_id: "r1" }), { action: "sync", restaurantId: "r1" });
  assert.deepEqual(parseWalletInput({ action: "apagar", restaurant_id: "r1" }), { error: "action inválida" });
  assert.deepEqual(parseWalletInput({ action: "save" }), { error: "Informe restaurant_id." });
  assert.deepEqual(parseWalletInput(null), { error: "action inválida" });
});

test("caixa: sync_card aceita a URL do QR ou o código", () => {
  assert.deepEqual(parseWalletInput({ action: "sync_card", restaurant_id: "r1", card: "https://x.app/app/loja/a?cartao=ab12" }), { action: "sync_card", restaurantId: "r1", cardCode: "ab12" });
  assert.deepEqual(parseWalletInput({ action: "sync_card", restaurant_id: "r1", card: "ab12" }), { action: "sync_card", restaurantId: "r1", cardCode: "ab12" });
  assert.deepEqual(parseWalletInput({ action: "sync_card", restaurant_id: "r1", card: "https://google.com" }), { error: "Informe o cartão." });
});
