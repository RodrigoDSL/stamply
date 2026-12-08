// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { progressText, tierProblem, TIER_LABEL } from "./tiers.ts";

const ok = { tiers_enabled: true, tier_silver_visits: 5, tier_gold_visits: 15, tier_silver_bonus: 0, tier_gold_bonus: 1, tier_diamond_visits: null, tier_diamond_bonus: 2 };

test("nomes", () => assert.deepEqual(TIER_LABEL, { bronze: "Bronze", silver: "Prata", gold: "Ouro", diamond: "Diamante" }));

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

test("diamante (opcional)", () => {
  const d = { ...ok, tier_diamond_visits: null, tier_diamond_bonus: 2 };
  assert.equal(TIER_LABEL.diamond, "Diamante");
  assert.equal(tierProblem(d), null);
  assert.equal(tierProblem({ ...d, tier_diamond_visits: 30 }), null);
  assert.match(tierProblem({ ...d, tier_diamond_visits: 15 }), /Diamante/);
  assert.match(tierProblem({ ...d, tier_diamond_visits: 501 }), /500/);
  assert.match(tierProblem({ ...d, tier_diamond_bonus: 6 }), /0 a 5/);
  assert.equal(progressText({ tier: "gold", next_tier: "diamond", missing: 2 }), "Faltam 2 visitas para Diamante");
  assert.equal(progressText({ tier: "diamond", next_tier: null, missing: 0 }), "Você está no nível máximo");
});
