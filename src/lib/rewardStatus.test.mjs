// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockText, rewardStatus } from "./rewardStatus.ts";

const rw = (cost, stock = null) => ({ stamps_cost: cost, stock });

test("pode resgatar", () => assert.deepEqual(rewardStatus(rw(5), 6), { ok: true, block: null, missing: 0, pct: 100 }));
test("faltam selos", () => {
  const s = rewardStatus(rw(10), 6);
  assert.deepEqual([s.ok, s.block, s.missing, s.pct], [false, "missing", 4, 60]);
  assert.equal(blockText(s.block, s.missing), "Faltam 4 selos");
  assert.equal(blockText("missing", 1), "Falta 1 selo");
});
test("esgotada vem antes de faltar selo", () => assert.equal(rewardStatus(rw(10, 0), 0).block, "out_of_stock"));
test("limites do dia", () => {
  assert.equal(rewardStatus(rw(5), 9, { left_today: 3, my_left_today: 0 }).block, "customer_daily_limit");
  assert.equal(rewardStatus(rw(5), 9, { left_today: 0, my_left_today: null }).block, "daily_limit");
  assert.equal(rewardStatus(rw(5), 9, { left_today: 2, my_left_today: 1 }).ok, true);
  assert.match(blockText("daily_limit", 0), /amanhã/);
});
