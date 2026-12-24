// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, hourWindow, storeDayEnd, storeMidnight } from "./storeTime.ts";
import { dayIn } from "./storeTime.ts";

const SP = "America/Sao_Paulo";

test("meia-noite da loja, em qualquer fuso do aparelho", () => {
  assert.equal(storeMidnight("2026-12-24", SP).toISOString(), "2026-12-24T03:00:00.000Z");
  assert.equal(storeMidnight("2026-12-24", "America/Manaus").toISOString(), "2026-12-24T04:00:00.000Z");
  assert.equal(storeMidnight("2026-07-01", "America/New_York").toISOString(), "2026-07-01T04:00:00.000Z");
  assert.equal(storeMidnight("2026-12-24", "Europe/Lisbon").toISOString(), "2026-12-24T00:00:00.000Z");
});

test("fim do dia volta para o mesmo dia ao editar (não anda 1 dia a cada salvar)", () => {
  let day = "2026-12-31";
  for (let i = 0; i < 3; i++) day = dayIn(storeDayEnd(day, SP).toISOString(), SP);
  assert.equal(day, "2026-12-31");
});

test("somar dias passa de mês e de ano", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("gráfico por hora começa às 6h, ou antes se houve visita de madrugada", () => {
  const day = Array(24).fill(0);
  day[12] = 3;
  assert.deepEqual([hourWindow(day).start, hourWindow(day).values.length], [6, 18]);
  day[1] = 2;
  assert.deepEqual([hourWindow(day).start, hourWindow(day).values[0]], [1, 2]);
  assert.equal(hourWindow(Array(24).fill(0)).start, 6);
});
