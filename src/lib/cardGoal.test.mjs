// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardGoal, cardSize, overCard, stampsText } from "./cardGoal.ts";
import { stampsText as walletText, walletGoal } from "../../supabase/functions/_shared/walletRules.ts";

const rws = [{ name: "Combo Natal", stamps_cost: 10 }, { name: "Combo Cafe", stamps_cost: 5 }];

test("a cartela é a configurada; o próximo prêmio só muda o 'faltam'", () => {
  const g = cardGoal(rws, 0, 3); // caso real: cartela de 3 com prêmios de 5 e 10 mostrava "0 de 5"
  assert.deepEqual([g.goal, g.next.name, g.missing], [3, "Combo Cafe", 5]);
  const h = cardGoal(rws, 6, 3);
  assert.deepEqual([h.goal, h.next.name, h.missing], [3, "Combo Natal", 4]);
});
test("tudo liberado e sem recompensas", () => {
  assert.deepEqual([cardGoal(rws, 12, 8).goal, cardGoal(rws, 12, 8).allUnlocked], [8, true]);
  assert.deepEqual([cardGoal([], 3, 8).goal, cardGoal([], 3, 8).allUnlocked], [8, false]);
  assert.equal(cardSize(null), 10);
  assert.equal(cardSize(0), 10);
});
test("app e carteira mostram o mesmo número", () => {
  for (const size of [0, null, 1, 3, 10, 100]) {
    assert.equal(cardSize(size), walletGoal(size));
    for (const b of [0, 3, 4, 12]) assert.equal(stampsText(b, cardSize(size)), walletText(b, walletGoal(size)));
  }
  assert.equal(stampsText(4, 3), "4 selos");
});
test("prêmio maior que a cartela", () => {
  assert.deepEqual(overCard(rws, 5).map((r) => r.name), ["Combo Natal"]);
  assert.deepEqual(overCard(rws, 10), []);
});
