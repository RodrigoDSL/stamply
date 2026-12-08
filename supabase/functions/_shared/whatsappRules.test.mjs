// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { fitInBudget, normalizePhoneBR, parseStatuses, templatePayload, validSignature } from "./whatsappRules.ts";

test("normaliza celular brasileiro", () => {
  assert.equal(normalizePhoneBR("(11) 99999-0000"), "5511999990000");
  assert.equal(normalizePhoneBR("+55 11 99999-0000"), "5511999990000");
  assert.equal(normalizePhoneBR("0055 81 3333-4444"), "558133334444");
  assert.equal(normalizePhoneBR("12345"), null);
  assert.equal(normalizePhoneBR("+1 415 555 0100"), null);
  assert.equal(normalizePhoneBR(null), null);
});

test("modelo com 3 variáveis e sem quebras de linha", () => {
  const p = templatePayload("5511999990000", "stamply_oferta", "pt_BR", "Café", "Volte!", "linha 1\nlinha 2");
  assert.equal(p.template.name, "stamply_oferta");
  assert.deepEqual(p.template.components[0].parameters.map((x) => x.text), ["Café", "Volte!", "linha 1 linha 2"]);
});

test("lê status do webhook e ignora o resto", () => {
  const body = { entry: [{ changes: [{ value: {
    statuses: [
      { id: "wamid.1", status: "delivered" },
      { id: "wamid.2", status: "failed", errors: [{ code: 131026, title: "Message undeliverable" }] },
      { id: "wamid.3", status: "deleted" },
      { status: "read" }
    ],
    messages: [{ id: "in.1" }]
  } }] }] };
  assert.deepEqual(parseStatuses(body), [
    { provider_id: "wamid.1", status: "delivered", error: null },
    { provider_id: "wamid.2", status: "failed", error: "131026 Message undeliverable" }
  ]);
  assert.deepEqual(parseStatuses(null), []);
});

test("assinatura do webhook", async () => {
  const body = '{"a":1}';
  const sig = "sha256=" + createHmac("sha256", "segredo").update(body).digest("hex");
  assert.equal(await validSignature("segredo", body, sig), true);
  assert.equal(await validSignature("outro", body, sig), false);
  assert.equal(await validSignature("segredo", body + " ", sig), false);
  assert.equal(await validSignature("segredo", body, null), false);
  assert.equal(await validSignature("", body, sig), false);
});

test("quantas mensagens cabem no teto", () => {
  assert.equal(fitInBudget(1000, 300, 35), 20);
  assert.equal(fitInBudget(100, 100, 35), 0);
  assert.equal(fitInBudget(100, 200, 35), 0);
  assert.equal(fitInBudget(100, 0, 0), 0);
});
