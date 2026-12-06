// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { automationProblem, birthDateProblem, birthdayLabel } from "./automations.ts";

const base = { reactivation_enabled: true, reactivation_days: 30, reactivation_title: "Sentimos sua falta", reactivation_message: "Volte!", reactivation_email: false, birthday_enabled: true, birthday_stamps: 1, referral_enabled: true, referral_referrer_stamps: 2, referral_friend_stamps: 1 };

test("configuração válida passa", () => assert.equal(automationProblem(base), null));

test("limites iguais aos do banco", () => {
  assert.match(automationProblem({ ...base, reactivation_days: 7 }), /14 e 180/);
  assert.match(automationProblem({ ...base, reactivation_days: 181 }), /14 e 180/);
  assert.match(automationProblem({ ...base, reactivation_title: " a " }), /título/);
  assert.match(automationProblem({ ...base, reactivation_message: "x".repeat(241) }), /mensagem/);
  assert.match(automationProblem({ ...base, birthday_stamps: 0 }), /1 a 10/);
  assert.match(automationProblem({ ...base, birthday_stamps: 11 }), /1 a 10/);
});

const today = new Date(Date.UTC(2026, 11, 6));

test("data de nascimento: válida e com 13 anos ou mais", () => {
  assert.equal(birthDateProblem("1990-06-15", today), null);
  assert.equal(birthDateProblem("2013-12-06", today), null);
  assert.match(birthDateProblem("2013-12-07", today), /13 anos/);
});

test("data de nascimento: datas impossíveis e antigas demais são recusadas", () => {
  assert.match(birthDateProblem("1990-02-30", today), /válida/);
  assert.match(birthDateProblem("15/06/1990", today), /válida/);
  assert.match(birthDateProblem("", today), /válida/);
  assert.match(birthDateProblem("1899-12-31", today), /1900/);
  assert.equal(birthDateProblem("2000-02-29", today), null);
});

test("rótulo do aniversário sem o ano", () => {
  assert.equal(birthdayLabel("1990-06-15"), "15 de junho");
  assert.equal(birthdayLabel("2000-01-01"), "1 de janeiro");
  assert.equal(birthdayLabel(null), null);
});

test("indicação: selos de 1 a 10 para cada lado", () => {
  assert.match(automationProblem({ ...base, referral_referrer_stamps: 0 }), /indicação/);
  assert.match(automationProblem({ ...base, referral_friend_stamps: 11 }), /indicação/);
  assert.equal(automationProblem({ ...base, referral_referrer_stamps: 10, referral_friend_stamps: 10 }), null);
});
