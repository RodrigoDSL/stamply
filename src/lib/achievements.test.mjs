import { test } from "node:test";
import assert from "node:assert/strict";
import { achievements } from "./achievements.ts";

const mv = (kind, delta, r, day) => ({ kind, delta, restaurant_id: r, created_at: `2026-11-${String(day).padStart(2, "0")}T10:00:00Z` });
const get = (list, id) => list.find((a) => a.id === id);

test("sem histórico, nada conquistado", () => {
  assert.ok(achievements([]).every((a) => !a.done && a.progress === 0));
});
test("conta lojas, prêmios e visitas em dias diferentes", () => {
  const moves = [mv("earn", 1, "a", 1), mv("earn", 1, "a", 1), mv("earn", 2, "a", 2), mv("earn", 1, "b", 3), mv("redeem", -3, "a", 4), mv("adjust", 5, "c", 5)];
  const l = achievements(moves);
  assert.equal(get(l, "first").done, true);
  assert.equal(get(l, "prize").done, true);
  assert.equal(get(l, "explorer").progress, 2); // ajuste não conta como loja visitada
  assert.equal(get(l, "loyal").progress, 2);    // dois dias diferentes na loja a
  assert.equal(get(l, "collector").progress, 5);
});
test("aniversário e indicação", () => {
  const l = achievements([mv("birthday", 2, "a", 1), mv("referral", 1, "a", 2)]);
  assert.equal(get(l, "bday").done, true);
  assert.equal(get(l, "friend").done, true);
});
