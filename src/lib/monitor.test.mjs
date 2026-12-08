// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isNoise, makeGate, toClientError } from "./monitor.ts";

test("ignora ruídos de extensão e rede", () => {
  assert.equal(isNoise("ResizeObserver loop limit exceeded"), true);
  assert.equal(isNoise("Script error."), true);
  assert.equal(isNoise("Failed to fetch"), true);
  assert.equal(isNoise("x is undefined", "at chrome-extension://abc/x.js"), true);
  assert.equal(isNoise("Cannot read properties of null"), false);
});

test("tira query string e token de resgate do caminho", () => {
  assert.equal(toClientError(new Error("x"), "/scan?c=SEGREDO").where, "/scan");
  assert.equal(toClientError(new Error("x"), "/r/abc123token").where, "/r/:token");
  assert.equal(toClientError("texto", "/app").message, "texto");
});

test("não repete a mesma mensagem e para no limite", () => {
  const g = makeGate(2);
  assert.equal(g("a"), true);
  assert.equal(g("a"), false);
  assert.equal(g("b"), true);
  assert.equal(g("c"), false);
});
