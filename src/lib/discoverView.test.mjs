// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHighlights, matchMenu, sortPlaces, matchStore, myPrizes, normalizeText, storeRewardRows } from "./discoverView.ts";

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

test("busca acha item do cardápio sem acento; sem termo não acha nada", () => {
  const items = [{ name: "Pão de queijo", description: null }, { name: "Suco", description: "de maçã" }];
  assert.deepEqual(matchMenu(items, "pao").map((m) => m.name), ["Pão de queijo"]);
  assert.deepEqual(matchMenu(items, "MACA").map((m) => m.name), ["Suco"]);
  assert.deepEqual(matchMenu(items, "  "), []);
});

const place = (id, cost, balance, stock = null) => ({ restaurant: { id, name: id, slug: id }, rewards: [{ id: "r" + id, name: "Prêmio " + id, stamps_cost: cost, stock }], balance: balance === null ? null : { balance } });

test("ordenar lojas: prêmio mais perto ignora esgotados; nome em ordem", () => {
  const xs = [place("c", 5, 4, 0), place("b", 10, 2), place("a", 10, 9)];
  assert.deepEqual(sortPlaces(xs, "prize").map((x) => x.restaurant.id), ["a", "b", "c"]);
  assert.deepEqual(sortPlaces(xs, "name").map((x) => x.restaurant.id), ["a", "b", "c"]);
  assert.equal(sortPlaces(xs, "near"), xs);
});

test("destaques: prêmio pronto, desafio aberto e promoção; sem cartão, ensina a começar", () => {
  const ch = { id: "d1", title: "Maratona", visits_needed: 3, bonus_stamps: 5, progress: 1, completed: false, restaurant_id: "a" };
  const camp = { id: "p1", restaurant_id: "a", name: "Dobro", rule_text: "Peça X", reward_name: "Suco" };
  const hs = buildHighlights([place("a", 5, 6)], [ch, { ...ch, id: "d2", completed: true }], [camp, { ...camp, id: "p2", restaurant_id: "fora" }]);
  assert.deepEqual(hs.map((h) => h.id), ["ready", "d1", "p1"]);
  assert.deepEqual(hs[1].progress, [1, 3]);
  assert.deepEqual(buildHighlights([place("a", 5, null)], [], []).map((h) => h.kind), ["first"]);
  assert.deepEqual(buildHighlights([], [], []), []);
});
