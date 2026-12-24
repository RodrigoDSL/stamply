// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { describeRead } from "./cardReads.ts";

test("texto e cor de cada leitura", () => {
  assert.deepEqual(describeRead({ action: "read", source: "camera", result: "ok", stamps: null }), { text: "QR lido", label: "Lido", tone: "neutral" });
  assert.deepEqual(describeRead({ action: "read", source: "typed", result: "code_not_found", stamps: null }), { text: "Código digitado", label: "Não existe", tone: "error" });
  assert.deepEqual(describeRead({ action: "stamp", source: "camera", result: "ok", stamps: 1 }), { text: "Dar 1 selo", label: "Feito", tone: "ok" });
  assert.deepEqual(describeRead({ action: "stamp", source: "camera", result: "card_daily_limit", stamps: 3 }), { text: "Dar 3 selos", label: "Limite do dia", tone: "warn" });
  assert.equal(describeRead({ action: "redeem", source: "camera", result: "algo_novo", stamps: 5 }).label, "Recusado");
});
