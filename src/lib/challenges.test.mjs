// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { challengeError, progressPct, endsText } from "./challenges.ts";

test("mensagens de erro", () => {
  assert.equal(challengeError("too_many"), "Já existem 3 desafios ativos. Encerre um para criar outro.");
  assert.equal(challengeError("invalid_period"), "O prazo precisa terminar no futuro e durar no máximo 90 dias.");
  assert.match(challengeError("too_few_days"), /1 visita por dia/);
  assert.equal(challengeError("xyz"), "Não foi possível criar o desafio.");
});

test("progresso em porcentagem", () => {
  assert.equal(progressPct(1, 4), 25);
  assert.equal(progressPct(9, 4), 100);
  assert.equal(progressPct(0, 0), 0);
});

test("prazo", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  assert.equal(endsText("2026-12-06T20:00:00Z", now), "Termina hoje");
  assert.equal(endsText("2026-12-07T13:00:00Z", now), "Termina amanhã");
  assert.equal(endsText("2026-12-16T12:00:00Z", now), "Faltam 10 dias");
});
