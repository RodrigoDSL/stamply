// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { clean, safePath } from "./pushRules.ts";
import { isExistingAccountError, staffRole } from "./staffRules.ts";

test("clean: só string, sem espaços nas pontas, com limite", () => {
  assert.equal(clean("  oi  ", 10), "oi");
  assert.equal(clean("abcdef", 3), "abc");
  assert.equal(clean(42, 10), "");
  assert.equal(clean(null, 10), "");
  assert.equal(clean({ a: 1 }, 10), "");
});

test("safePath: aceita caminhos internos", () => {
  for (const p of ["/app/avisos", "/app/loja/cafe-do-ze", "/app/loja/x?tab=premios#top"]) assert.equal(safePath(p), p);
});

test("safePath: recusa links externos e esquisitos", () => {
  for (const p of ["https://mal.com", "//mal.com", "/\\mal.com", "javascript:alert(1)", "app/avisos", "/a b", "", null, 1]) {
    assert.equal(safePath(p), "/app/avisos", String(p));
  }
});

test("convite: reconhece 'já tem conta' e não confunde com outras falhas", () => {
  assert.equal(isExistingAccountError({ message: "A user with this email address has already been registered" }), true);
  assert.equal(isExistingAccountError({ message: "User already exists" }), true);
  assert.equal(isExistingAccountError({ message: "Rate limit exceeded" }), false);
  assert.equal(isExistingAccountError(null), false);
  assert.equal(isExistingAccountError({}), false);
});

test("convite: papel caixa por padrão, gerente aceito, resto recusado", () => {
  assert.equal(staffRole(undefined), "cashier");
  assert.equal(staffRole("cashier"), "cashier");
  assert.equal(staffRole("manager"), "manager");
  assert.equal(staffRole("owner"), null);
  assert.equal(staffRole("restaurant"), null);
  assert.equal(staffRole(1), null);
});
