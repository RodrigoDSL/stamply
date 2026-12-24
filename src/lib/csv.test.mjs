// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell } from "./csv.ts";

test("nome de cliente não vira fórmula no Excel", () => {
  assert.equal(csvCell('=HYPERLINK("http://x";"clique")'), `"'=HYPERLINK(""http://x"";""clique"")"`);
  assert.equal(csvCell("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(csvCell("+cmd|x"), "'+cmd|x");
});

test("números e telefones continuam iguais", () => {
  for (const v of [-5, 10, "-3,50", "+55 (11) 98888-7777", "Ana", "ana@x.com"]) assert.equal(csvCell(v), String(v));
  assert.equal(csvCell(null), "");
  assert.equal(csvCell("a;b"), '"a;b"');
});
