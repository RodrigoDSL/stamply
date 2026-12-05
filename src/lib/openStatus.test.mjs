// Rodar: node --experimental-strip-types --test src/lib/openStatus.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStatus } from "./openStatus.ts";

const SP = "America/Sao_Paulo"; // UTC-3 o ano todo (sem horário de verão)
// 2026-12-07 é segunda-feira. Horários abaixo em UTC = hora de São Paulo + 3.
const at = (iso) => new Date(iso);

const night = { mon: { open: "18:00", close: "02:00" } };

// Review Focus 1: horário que cruza a meia-noite
test("18:00–02:00: aberto às 23:00 de segunda", () => {
  const s = openStatus(night, at("2026-12-08T02:00:00Z"), SP); // seg 23:00 em SP
  assert.equal(s.open, true);
  assert.equal(s.label, "Aberto até 02:00");
});

test("18:00–02:00: aberto à 01:00 de terça, vindo de segunda", () => {
  const s = openStatus(night, at("2026-12-08T04:00:00Z"), SP); // ter 01:00 em SP
  assert.equal(s.open, true);
  assert.equal(s.label, "Aberto até 02:00");
});

test("18:00–02:00: fechado às 03:00 de terça", () => {
  const s = openStatus(night, at("2026-12-08T06:00:00Z"), SP); // ter 03:00 em SP
  assert.equal(s.open, false);
});

test("18:00–02:00: fechado às 02:00 em ponto (fechamento é exclusivo)", () => {
  const s = openStatus(night, at("2026-12-08T05:00:00Z"), SP); // ter 02:00 em SP
  assert.equal(s.open, false);
});

test("18:00–02:00: antes de abrir na segunda mostra a hora de abertura", () => {
  const s = openStatus(night, at("2026-12-07T15:00:00Z"), SP); // seg 12:00 em SP
  assert.equal(s.open, false);
  assert.equal(s.label, "Abre às 18:00");
});

// Review Focus 2: dia sem horário cadastrado
test("dia sem horário (null): fechado, 'Fechado hoje'", () => {
  const s = openStatus({ mon: null, tue: { open: "08:00", close: "18:00" } }, at("2026-12-07T15:00:00Z"), SP);
  assert.deepEqual(s, { open: false, label: "Fechado hoje" });
});

test("dia ausente do objeto também conta como fechado hoje", () => {
  const s = openStatus({ tue: { open: "08:00", close: "18:00" } }, at("2026-12-07T15:00:00Z"), SP);
  assert.deepEqual(s, { open: false, label: "Fechado hoje" });
});

test("schedule null (loja sem horário): 'Horário não informado'", () => {
  const s = openStatus(null, at("2026-12-07T15:00:00Z"), SP);
  assert.deepEqual(s, { open: false, label: "Horário não informado" });
});

test("horário inválido no dia nunca abre a loja", () => {
  const s = openStatus({ mon: { open: "25:00", close: "xx" } }, at("2026-12-07T15:00:00Z"), SP);
  assert.equal(s.open, false);
});

// Review Focus 3: fuso do aparelho ≠ fuso da loja
test("mesmo instante: resultado segue o fuso informado (São Paulo x Lisboa)", () => {
  const schedule = { mon: { open: "18:00", close: "22:00" } };
  const instant = at("2026-12-07T23:00:00Z"); // 20:00 em SP, 23:00 em Lisboa (UTC+0 em dezembro)
  assert.equal(openStatus(schedule, instant, SP).open, true);
  assert.equal(openStatus(schedule, instant, "Europe/Lisbon").open, false);
});

test("turno normal: depois de fechar mostra 'Fechado agora'", () => {
  const s = openStatus({ mon: { open: "08:00", close: "18:00" } }, at("2026-12-07T22:00:00Z"), SP); // seg 19:00
  assert.deepEqual(s, { open: false, label: "Fechado agora" });
});

test("fechamento 00:00 vale como meia-noite do mesmo turno", () => {
  const sched = { mon: { open: "18:00", close: "00:00" } };
  assert.equal(openStatus(sched, at("2026-12-08T02:30:00Z"), SP).open, true); // seg 23:30
  assert.equal(openStatus(sched, at("2026-12-08T03:30:00Z"), SP).open, false); // ter 00:30
});

// ---------- Tarefa 5: rótulo de texto gerado a partir do horário ----------
import { scheduleLabel } from "./openStatus.ts";

const h = (open, close) => ({ open, close });

test("rótulo agrupa dias seguidos com o mesmo horário (semana começa na segunda)", () => {
  const s = { mon: h("08:00", "18:00"), tue: h("08:00", "18:00"), wed: h("08:00", "18:00"), thu: h("08:00", "18:00"), fri: h("08:00", "18:00"), sat: h("09:00", "13:00"), sun: null };
  assert.equal(scheduleLabel(s), "Seg a sex, 08:00–18:00 · Sáb, 09:00–13:00 · Dom, fechado");
});

test("rótulo usa 'e' para dois dias seguidos", () => {
  const s = { sat: h("10:00", "14:00"), sun: h("10:00", "14:00") };
  assert.equal(scheduleLabel(s), "Seg a sex, fechado · Sáb e dom, 10:00–14:00");
});

test("rótulo: mesmo horário a semana toda", () => {
  const all = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, h("08:00", "22:00")]));
  assert.equal(scheduleLabel(all), "Todos os dias, 08:00–22:00");
});

test("rótulo: turno que passa da meia-noite", () => {
  assert.equal(scheduleLabel({ fri: h("18:00", "02:00") }), "Seg a qui, fechado · Sex, 18:00–02:00 · Sáb e dom, fechado");
});

test("rótulo: sem horário cadastrado vira texto vazio; tudo fechado vira 'Fechado'", () => {
  assert.equal(scheduleLabel(null), "");
  assert.equal(scheduleLabel({}), "Fechado");
});

import { weekdayIn } from "./openStatus.ts";

test("weekdayIn: dia da semana no fuso da loja, não no do aparelho", () => {
  const instant = new Date("2026-12-08T02:00:00Z"); // seg 23:00 em SP, ter 02:00 em Lisboa
  assert.equal(weekdayIn(instant, "America/Sao_Paulo"), "mon");
  assert.equal(weekdayIn(instant, "Europe/Lisbon"), "tue");
});
