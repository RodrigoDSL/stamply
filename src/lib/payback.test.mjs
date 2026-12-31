import test from "node:test";
import assert from "node:assert/strict";
import { visitsToPay } from "./payback.ts";

test("visitas que pagam a mensalidade, sempre para cima", () => {
  assert.equal(visitsToPay(7900, 30, 30), 9);
  assert.equal(visitsToPay(14900, 30, 30), 17);
  assert.equal(visitsToPay(9000, 30, 30), 10);
});

test("sem preço, gasto ou margem não há conta", () => {
  for (const a of [[0, 30, 30], [7900, 0, 30], [7900, 30, 0], [NaN, 30, 30]]) assert.equal(visitsToPay(...a), null);
});
