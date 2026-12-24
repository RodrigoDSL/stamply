// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseMoney } from "./money.ts";

test("valor em reais, do jeito que se digita no Brasil", () => {
  for (const [txt, n] of [["12,90", 12.9], ["12.90", 12.9], ["R$ 1.234,50", 1234.5], ["1.500", 1500], ["1.234.567", null], ["50", 50], ["0,5", 0.5], ["35.5", 35.5]])
    assert.equal(parseMoney(txt), n, txt);
});

test("inválido vira null, nunca NaN", () => {
  for (const txt of ["", "  ", "abc", "1,2,3", "12,345", ",", "-5"]) assert.equal(parseMoney(txt), null, txt);
});
