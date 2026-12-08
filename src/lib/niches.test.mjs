// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { NICHES, nicheById, nicheRewardRows, suggestNiche } from "./niches.ts";

test("os cinco nichos existem e respeitam as regras do banco", () => {
  assert.deepEqual(NICHES.map((n) => n.id), ["restaurante", "barbearia", "petshop", "assistencia", "academia"]);
  for (const n of NICHES) {
    assert.ok(n.stamps_required >= 1 && n.stamps_required <= 30, n.id);
    assert.ok(n.rewards.length >= 1);
    for (const r of n.rewards) {
      assert.ok(r.stamps_cost >= 1 && r.stamps_cost <= n.stamps_required, `${n.id}: ${r.name}`);
      assert.ok(r.name.length >= 2 && r.name.length <= 80);
      if (r.daily_limit != null) assert.ok(r.daily_limit >= 1 && r.daily_limit <= 10000);
      if (r.customer_daily_limit != null) assert.ok(r.customer_daily_limit >= 1 && r.customer_daily_limit <= 100);
    }
    // o prêmio maior fecha o cartão
    assert.equal(Math.max(...n.rewards.map((r) => r.stamps_cost)), n.stamps_required, n.id);
  }
});

test("linhas prontas para inserir", () => {
  const rows = nicheRewardRows(nicheById("barbearia"), "r1", "p1");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], { restaurant_id: "r1", program_id: "p1", name: "Barba grátis", stamps_cost: 5, daily_limit: null, customer_daily_limit: 1, is_active: true, sort_order: 1 });
});

test("sugere o modelo pela categoria", () => {
  assert.equal(suggestNiche("Barbearia"), "barbearia");
  assert.equal(suggestNiche("Pizzaria"), "restaurante");
  assert.equal(suggestNiche("Pet shop"), "petshop");
  assert.equal(suggestNiche("Outro"), null);
  assert.equal(suggestNiche(null), null);
});
