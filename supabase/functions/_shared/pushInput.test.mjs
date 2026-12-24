// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignPushTargets, clean, publicPushKey, safePath } from "./pushRules.ts";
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

test("chave pública de push: só passa no formato certo", () => {
  const k = "B" + "a".repeat(86);
  assert.equal(publicPushKey(` ${k} `), k);
  assert.equal(publicPushKey(undefined), null);
  assert.equal(publicPushKey("abc"), null);
});

test("campanha no celular: só quem aceitou e ainda não teve aviso da loja hoje", () => {
  const now = new Date("2026-12-24T18:00:00Z"), tz = "America/Sao_Paulo";
  const audience = [
    { customer_id: "a", marketing_opt_in: true }, { customer_id: "b", marketing_opt_in: false },
    { customer_id: "c", marketing_opt_in: true }, { customer_id: "d", marketing_opt_in: true }
  ];
  const recent = [{ customer_id: "c", created_at: "2026-12-24T12:00:00Z" }, { customer_id: "d", created_at: "2026-12-23T12:00:00Z" }];
  assert.deepEqual(campaignPushTargets(audience, recent, now, tz), ["a", "d"]);
});
