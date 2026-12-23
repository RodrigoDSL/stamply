// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./safeNext.ts";

test("caminhos do app passam, com busca", () => {
  assert.equal(safeNext("/app/escanear?c=ABC123"), "/app/escanear?c=ABC123");
  assert.equal(safeNext("/restaurant"), "/restaurant");
});

test("outro site é recusado", () => {
  for (const x of ["https://mal.com", "//mal.com", "/\\mal.com", "\\\\mal.com", "/\t/mal.com", "javascript:alert(1)", "/ /mal.com", "", null, undefined]) {
    assert.equal(safeNext(x), null, String(x));
  }
});
