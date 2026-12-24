// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { reloadOnce } from "./reloadOnce.ts";

function win(onLine = true) {
  const m = new Map();
  const w = { reloads: 0, navigator: { onLine }, sessionStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, location: { reload: () => w.reloads++ } };
  return w;
}

test("recarrega uma vez e não entra em laço", () => {
  const w = win();
  assert.equal(reloadOnce(w, 1_000_000), true);
  assert.equal(reloadOnce(w, 1_005_000), false);
  assert.equal(w.reloads, 1);
  assert.equal(reloadOnce(w, 1_061_000), true); // outra publicação, mais tarde
});

test("sem internet ou sem armazenamento, não recarrega", () => {
  const off = win(false);
  assert.equal(reloadOnce(off, 1_000_000), false);
  const w = win();
  w.sessionStorage.getItem = () => { throw new Error("bloqueado"); };
  assert.equal(reloadOnce(w, 1_000_000), false);
  assert.equal(w.reloads + off.reloads, 0);
});
