// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchStore, myPrizes, normalizeText, storeRewardRows } from "./discoverView.ts";

const rw = (id, name, cost, stock = null, image_url = null) => ({ id, name, stamps_cost: cost, stock, image_url });
const store = (id, name, rewards, bal) => ({
  restaurant: { id, name, slug: id, brand_color: "#000" }, rewards, balance: bal === null ? null : { balance: bal }
});

test("busca ignora acento e maiúsculas", () => assert.equal(normalizeText("  Açaí do JOÃO "), "acai do joao"));

test("busca por nome da loja ou da recompensa", () => {
  const bk = store("bk", "Burguer King", [rw("a", "Combo Café", 5), rw("b", "Whopper", 10)], 0);
  assert.deepEqual(matchStore(bk, ""), { match: true, rewardIds: [] });
  assert.deepEqual(matchStore(bk, "burguer"), { match: true, rewardIds: [] });
  assert.deepEqual(matchStore(bk, "cafe"), { match: true, rewardIds: ["a"] });
  assert.deepEqual(matchStore(bk, "pizza"), { match: false, rewardIds: [] });
});

test("seus prêmios: só lojas com selos; pode resgatar primeiro, depois falta menos", () => {
  const rows = myPrizes([
    store("bk", "BK", [rw("a", "Combo Cafe", 5), rw("b", "Combo Natal", 10)], 6),
    store("pz", "Pizza", [rw("c", "Pizza", 8), rw("d", "Esgotada", 2, 0)], 7),
    store("nv", "Nova", [rw("e", "Brinde", 1)], null)
  ]);
  assert.deepEqual(rows.map((r) => [r.reward.id, r.status, r.missing]), [
    ["a", "ready", 0], ["c", "missing", 1], ["b", "missing", 4], ["d", "out_of_stock", 0]
  ]);
});

test("linhas da loja: até 3, destaca o que a busca achou e conta o resto", () => {
  const s = store("bk", "BK", [rw("a", "A", 5), rw("b", "B", 10), rw("c", "C", 15), rw("d", "D", 20)], 6);
  const v = storeRewardRows(s, []);
  assert.deepEqual(v.rows.map((r) => r.reward.id), ["a", "b", "c"]);
  assert.equal(v.more, 1);
  const h = storeRewardRows(s, ["d"]);
  assert.equal(h.rows[0].reward.id, "d");
  assert.equal(h.rows[0].highlight, true);
  assert.equal(storeRewardRows(store("x", "X", [rw("z", "Z", 3)], null), []).rows.length, 1);
});
