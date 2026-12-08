// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardGoal } from "./cardGoal.ts";

const rws = [{ name: "Combo Natal", stamps_cost: 10 }, { name: "Combo Cafe", stamps_cost: 5 }];

test("meta = próxima recompensa, não o tamanho da cartela", () => {
  const g = cardGoal(rws, 0, 10);
  assert.equal(g.goal, 5);
  assert.equal(g.next.name, "Combo Cafe");
  assert.equal(g.missing, 5);
});
test("depois da primeira, a meta é a seguinte", () => {
  const g = cardGoal(rws, 6, 10);
  assert.deepEqual([g.goal, g.next.name, g.missing], [10, "Combo Natal", 4]);
});
test("tudo liberado: maior recompensa", () => {
  const g = cardGoal(rws, 12, 10);
  assert.deepEqual([g.goal, g.next, g.missing, g.allUnlocked], [10, null, 0, true]);
});
test("sem recompensas: cartela do programa, senão 10", () => {
  assert.equal(cardGoal([], 3, 8).goal, 8);
  assert.equal(cardGoal([], 3, null).goal, 10);
  assert.equal(cardGoal([], 3).allUnlocked, false);
});
