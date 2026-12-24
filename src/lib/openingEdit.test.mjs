// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyToAllDays, editDay } from "./openingEdit.ts";

test("digitar a hora em um dia fechado abre o dia", () => {
  assert.deepEqual(editDay(null, { open: "09:00" }), { open: "09:00", close: "18:00" });
  assert.deepEqual(editDay(null, { open: "19:00" }), { open: "19:00", close: "23:00" });
  assert.deepEqual(editDay(null, { open: "23:00" }), { open: "23:00", close: "02:00" });
  assert.deepEqual(editDay(null, { close: "17:00" }), { open: "08:00", close: "17:00" });
  assert.deepEqual(editDay(null, { close: "02:00" }), { open: "18:00", close: "02:00" });
});

test("em dia aberto muda só o campo editado; apagar a hora não fecha o dia", () => {
  assert.deepEqual(editDay({ open: "08:00", close: "18:00" }, { close: "20:30" }), { open: "08:00", close: "20:30" });
  assert.deepEqual(editDay({ open: "08:00", close: "18:00" }, { open: "" }), { open: "", close: "18:00" });
  assert.equal(editDay(null, { open: "" }), null);
});

test("copiar repete o horário nos 7 dias", () => {
  const s = copyToAllDays({ open: "10:00", close: "22:00" });
  assert.equal(Object.keys(s).length, 7);
  assert.ok(Object.values(s).every((d) => d.open === "10:00" && d.close === "22:00"));
});
