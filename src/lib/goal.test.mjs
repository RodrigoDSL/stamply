import { test } from "node:test";
import assert from "node:assert/strict";
import { goalProgress } from "./goal.ts";

const d = (s) => new Date(s + "T12:00:00");

test("no ritmo na metade do mês", () => {
  const g = goalProgress(160, 300, d("2026-11-15")); // 30 dias, esperado 150
  assert.equal(g.pct, 53);
  assert.equal(g.expected, 150);
  assert.match(g.message, /No ritmo: faltam 140 selos em 16 dia/);
});
test("abaixo do ritmo sugere selos por dia", () => {
  const g = goalProgress(50, 300, d("2026-11-15"));
  assert.match(g.message, /cerca de 16 selos por dia/);
});
test("meta batida", () => {
  assert.match(goalProgress(320, 300, d("2026-11-20")).message, /Meta batida/);
});
