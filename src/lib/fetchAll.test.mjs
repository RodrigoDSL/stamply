// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchAll } from "./fetchAll.ts";

const table = (n) => {
  const all = Array.from({ length: n }, (_, i) => i);
  return async (from, to) => ({ data: all.slice(from, Math.min(to + 1, from + 1000)), error: null });
};

test("passa do limite de 1000 linhas por resposta", async () => {
  assert.equal((await fetchAll(table(2500))).length, 2500);
  assert.equal((await fetchAll(table(1000))).length, 1000);
  assert.equal((await fetchAll(table(0))).length, 0);
});

test("erro em qualquer página é erro (nunca total pela metade)", async () => {
  await assert.rejects(fetchAll(async (from) => (from ? { data: null, error: new Error("rede") } : table(2500)(0, 999))), /rede/);
});
