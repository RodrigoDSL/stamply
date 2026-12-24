// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { almostThere, dormant, greeting, monthSummary, readyRewards, sortCards } from "./dashboard.ts";

const now = new Date("2026-12-08T15:00:00");
const daysAgo = (n) => new Date(now.getTime() - n * 86_400_000).toISOString();
const rw = (id, cost, stock = null) => ({ id, name: id, stamps_cost: cost, stock });
const card = (id, bal, rewards, last = daysAgo(1)) => ({
  restaurant: { id, name: id, slug: id, brand_color: "#000" }, rewards, balance: bal === null ? null : { balance: bal, last_visit_at: last }
});

test("resumo de 30 dias", () => {
  const moves = [
    { kind: "earn", delta: 1, created_at: daysAgo(2) },
    { kind: "tier", delta: 2, created_at: daysAgo(2) },
    { kind: "earn", delta: 1, created_at: daysAgo(10) },
    { kind: "redeem", delta: -5, created_at: daysAgo(3) },
    { kind: "adjust", delta: 4, created_at: daysAgo(3) },
    { kind: "earn", delta: 1, created_at: daysAgo(40) }
  ];
  assert.deepEqual(monthSummary(moves, now), { visits: 2, stamps: 4, redeemed: 1 });
  assert.deepEqual(monthSummary([], now), { visits: 0, stamps: 0, redeemed: 0 });
});

test("duas compras no mesmo dia e loja são 1 visita", () => {
  const e = (restaurant_id, created_at) => ({ kind: "earn", delta: 1, restaurant_id, created_at });
  const moves = [e("a", "2026-12-07T12:00:00Z"), e("a", "2026-12-07T20:00:00Z"), e("b", "2026-12-07T20:00:00Z"), e("a", "2026-12-06T12:00:00Z")];
  assert.deepEqual(monthSummary(moves, now), { visits: 3, stamps: 4, redeemed: 0 });
});

test("prêmios liberados ignoram estoque zerado e vêm do mais valioso", () => {
  const out = readyRewards([card("a", 10, [rw("cafe", 5), rw("bolo", 10), rw("caneca", 3, 0), rw("pizza", 20)]), card("b", null, [rw("x", 0)])]);
  assert.deepEqual(out.map((x) => x.reward.id), ["bolo", "cafe"]);
});

test("quase lá: até 2 selos, do mais perto", () => {
  const out = almostThere([card("a", 8, [rw("r", 10)]), card("b", 4, [rw("r", 5)]), card("c", 1, [rw("r", 10)]), card("d", 10, [rw("r", 10)])]);
  assert.deepEqual(out.map((x) => [x.card.restaurant.id, x.missing]), [["b", 1], ["a", 2]]);
  assert.equal(out[0].pct, 80);
});

test("selos parados há 30+ dias", () => {
  const out = dormant([card("a", 3, [], daysAgo(45)), card("b", 0, [], daysAgo(90)), card("c", 2, [], daysAgo(5))], now);
  assert.deepEqual(out.map((x) => [x.card.restaurant.id, x.days]), [["a", 45]]);
});

test("ordenação e filtro dos cartões", () => {
  const cs = [card("a", 2, [rw("r", 5)], daysAgo(1)), card("b", 9, [rw("r", 5)], daysAgo(9)), card("c", 4, [rw("r", 10)], daysAgo(3))];
  assert.deepEqual(sortCards(cs, "recent").map((c) => c.restaurant.id), ["a", "c", "b"]);
  assert.deepEqual(sortCards(cs, "most").map((c) => c.restaurant.id), ["b", "c", "a"]);
  assert.deepEqual(sortCards(cs, "ready").map((c) => c.restaurant.id), ["b"]);
});

test("saudação", () => {
  assert.equal(greeting(new Date("2026-12-08T09:00:00")), "Bom dia");
  assert.equal(greeting(new Date("2026-12-08T15:00:00")), "Boa tarde");
  assert.equal(greeting(new Date("2026-12-08T21:00:00")), "Boa noite");
});
