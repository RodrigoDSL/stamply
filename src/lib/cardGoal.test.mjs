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

import { scanGoal } from "./cardGoal.ts";

test("tela de selo recebido: meta vem da próxima recompensa, não do tamanho da cartela", () => {
  // programa com cartela de 10, mas a próxima recompensa custa 5 (o bug mostrava "3 de 10")
  assert.equal(scanGoal({ balance: 3, stamps_required: 10, next_reward: { name: "Combo", missing: 2 }, unlocked_rewards: [] }), 5);
  // tudo liberado: grade cheia até a mais cara liberada
  assert.equal(scanGoal({ balance: 6, stamps_required: 10, next_reward: null, unlocked_rewards: [{ stamps_cost: 3 }, { stamps_cost: 5 }] }), 5);
  // loja sem recompensas: tamanho da cartela
  assert.equal(scanGoal({ balance: 2, stamps_required: 8, next_reward: null, unlocked_rewards: [] }), 8);
  assert.equal(scanGoal({ balance: 2, stamps_required: 0, next_reward: null, unlocked_rewards: [] }), 10);
});
