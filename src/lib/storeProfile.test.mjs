import test from "node:test";
import assert from "node:assert/strict";
import { storeProfile } from "./storeProfile.ts";

const missing = (r) => storeProfile(r).filter((i) => !i.done).map((i) => i.id);

test("loja vazia: falta tudo; semana toda fechada e texto em branco não contam", () => {
  assert.equal(missing({}).length, 8);
  assert.equal(missing({ description: "  ", opening_schedule: { mon: null, tue: null } }).length, 8);
});

test("só aponta o que falta", () => {
  const r = { logo_url: "l", cover_url: "c", description: "Lanches", phone: "85", address: "Rua A", opening_schedule: { mon: { open: "11:00", close: "22:00" } } };
  assert.deepEqual(missing(r), ["instagram", "google"]);
});
