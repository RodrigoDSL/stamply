// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeEdits } from "./mergeEdits.ts";

test("dados novos do servidor não apagam o que ainda não foi salvo", () => {
  const before = { id: "r1", name: "Café", logo_url: null, opening_schedule: { mon: null } };
  const editing = { ...before, name: "Café Novo", opening_schedule: { mon: { open: "08:00", close: "18:00" } } };
  const server = { ...before, logo_url: "https://x/logo.png", opening_schedule: { mon: null } };
  assert.deepEqual(mergeEdits(editing, before, server), { ...editing, logo_url: "https://x/logo.png" });
});

test("outra loja, ou nada em edição, usa o servidor", () => {
  assert.equal(mergeEdits({ id: "a", name: "x" }, { id: "a", name: "y" }, { id: "b", name: "z" }).name, "z");
  assert.equal(mergeEdits(null, null, { id: "b", name: "z" }).name, "z");
});
