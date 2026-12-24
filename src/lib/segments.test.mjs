// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { returnPanel, segmentOf } from "./segments.ts";

const now = new Date("2026-12-08T12:00:00Z");
const ago = (d) => new Date(now.getTime() - d * 86_400_000).toISOString();
const row = (visits, first, last) => ({ visits, first_visit_at: ago(first), last_visit_at: ago(last) });

test("separa por frequência e tempo desde a última visita", () => {
  assert.equal(segmentOf(row(1, 3, 3), now), "novo");
  assert.equal(segmentOf(row(6, 200, 2), now), "frequente");
  assert.equal(segmentOf(row(2, 90, 10), now), "ocasional");
  assert.equal(segmentOf(row(9, 300, 30), now), "em_risco");
  assert.equal(segmentOf(row(9, 300, 59), now), "em_risco");
  assert.equal(segmentOf(row(9, 300, 60), now), "sumido");
  assert.equal(segmentOf({ visits: 0, first_visit_at: null, last_visit_at: null }, now), "sumido");
});

test("novo que já voltou 4 vezes conta como frequente", () => {
  assert.equal(segmentOf(row(4, 10, 1), now), "frequente");
});

test("painel de retorno", () => {
  const p = returnPanel([row(1, 3, 3), row(6, 200, 2), row(2, 90, 10), row(9, 300, 40), row(1, 100, 100)], now);
  assert.equal(p.total, 5);
  assert.deepEqual(p.counts, { novo: 1, frequente: 1, ocasional: 1, em_risco: 1, sumido: 1 });
  assert.equal(p.returnRate, 60);
  assert.equal(p.cameBack30, 2);
  assert.equal(returnPanel([], now).returnRate, 0);
});

test("cliente novo com várias visitas não entra em clientes antigos que voltaram", () => {
  assert.equal(returnPanel([row(5, 10, 1), row(5, 100, 1)], now).cameBack30, 1);
});
