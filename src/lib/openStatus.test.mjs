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
