// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { progressText, tierProblem, TIER_LABEL } from "./tiers.ts";

const ok = { tiers_enabled: true, tier_silver_visits: 5, tier_gold_visits: 15, tier_silver_bonus: 0, tier_gold_bonus: 1 };

test("nomes", () => assert.deepEqual(TIER_LABEL, { bronze: "Bronze", silver: "Prata", gold: "Ouro" }));

test("configuração dos níveis", () => {
  assert.equal(tierProblem(ok), null);
  assert.match(tierProblem({ ...ok, tier_silver_visits: 15 }), /Prata/);
  assert.match(tierProblem({ ...ok, tier_silver_visits: 0 }), /Prata/);
  assert.match(tierProblem({ ...ok, tier_gold_visits: 201 }), /200/);
  assert.match(tierProblem({ ...ok, tier_gold_bonus: 6 }), /0 a 5/);
});

test("progresso", () => {
  assert.equal(progressText({ tier: "bronze", next_tier: "silver", missing: 3 }), "Faltam 3 visitas para Prata");
  assert.equal(progressText({ tier: "silver", next_tier: "gold", missing: 1 }), "Falta 1 visita para Ouro");
  assert.equal(progressText({ tier: "gold", next_tier: null, missing: 0 }), "Você está no nível máximo");
});
