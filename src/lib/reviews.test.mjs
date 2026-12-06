// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { canEditReply, reviewStats, showGoogleInvite } from "./reviews.ts";

const NOW = new Date("2026-12-06T12:00:00Z");
const ago = (d) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const r = (rating, days, comment = null) => ({ id: `${rating}-${days}`, rating, comment, created_at: ago(days), customer_name: null });

test("média, variação e distribuição dos últimos 30 dias", () => {
  const s = reviewStats([r(5, 1, "Ótimo"), r(4, 2), r(3, 10, "Ok"), r(2, 40), r(4, 45)], NOW);
  assert.equal(s.count, 3);
  assert.equal(s.avg, 4);
  assert.equal(s.prevAvg, 3);
  assert.equal(s.delta, 1);
  assert.deepEqual(s.dist, [0, 0, 1, 1, 1]);
  assert.deepEqual(s.recent.map((x) => x.comment), ["Ótimo", "Ok"]);
});

test("sem notas: média e variação vazias", () => {
  const s = reviewStats([], NOW);
  assert.equal(s.avg, null);
  assert.equal(s.delta, null);
  assert.equal(s.count, 0);
  assert.equal(reviewStats([r(5, 2)], NOW).delta, null);
});

test("no máximo 5 comentários recentes, do mais novo ao mais velho", () => {
  const rows = [1, 2, 3, 4, 5, 6, 7].map((d) => r(5, d, `c${d}`));
  assert.deepEqual(reviewStats(rows, NOW).recent.map((x) => x.comment), ["c1", "c2", "c3", "c4", "c5"]);
});

test("convite ao Google só com nota 4 ou 5 e link https", () => {
  assert.equal(showGoogleInvite(5, "https://g.page/r/x/review"), true);
  assert.equal(showGoogleInvite(4, "https://g.page/r/x/review"), true);
  assert.equal(showGoogleInvite(3, "https://g.page/r/x/review"), false);
  assert.equal(showGoogleInvite(5, null), false);
  assert.equal(showGoogleInvite(5, "http://g.page"), false);
  assert.equal(showGoogleInvite(5, "javascript:alert(1)"), false);
});

test("média por recompensa", () => {
  const rows = [
    { ...r(5, 1), reward_name: "Café" }, { ...r(4, 2), reward_name: "Café" }, { ...r(2, 3), reward_name: "Bolo" },
    { ...r(1, 40), reward_name: "Bolo" } // fora dos 30 dias
  ];
  assert.deepEqual(reviewStats(rows, NOW).byReward, [{ name: "Café", avg: 4.5, count: 2 }, { name: "Bolo", avg: 2, count: 1 }]);
});

test("resposta: editável por 24 h a partir da primeira", () => {
  assert.equal(canEditReply(null, NOW), true);
  assert.equal(canEditReply(new Date(NOW.getTime() - 23 * 3_600_000).toISOString(), NOW), true);
  assert.equal(canEditReply(new Date(NOW.getTime() - 25 * 3_600_000).toISOString(), NOW), false);
});
