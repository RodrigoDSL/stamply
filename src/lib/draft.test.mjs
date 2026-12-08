// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { clearDraft, draftKey, readDraft, writeDraft } from "./draft.ts";

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test("chave por tela", () => assert.equal(draftKey("campanhas"), "stamply-draft:campanhas"));

test("guarda, restaura e limpa o rascunho", () => {
  const s = mem();
  assert.deepEqual(readDraft(s, "x", { a: "" }), { a: "" });
  writeDraft(s, "x", { a: "oi" });
  assert.deepEqual(readDraft(s, "x", { a: "" }), { a: "oi" });
  clearDraft(s, "x");
  assert.deepEqual(readDraft(s, "x", { a: "" }), { a: "" });
});

test("rascunho vazio não ocupa espaço; armazenamento quebrado não derruba a tela", () => {
  const s = mem();
  writeDraft(s, "q", "");
  assert.equal(s.m.size, 0);
  s.setItem(draftKey("bad"), "{nao é json");
  assert.equal(readDraft(s, "bad", "padrão"), "padrão");
  const broken = { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); }, removeItem() { throw new Error("x"); } };
  assert.equal(readDraft(broken, "q", "a"), "a");
  writeDraft(broken, "q", "b");
  clearDraft(broken, "q");
});
