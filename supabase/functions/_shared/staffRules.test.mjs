// Rodar: node --experimental-strip-types --test supabase/functions/_shared/staffRules.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeEmail } from "./staffRules.ts";

test("e-mail é normalizado (minúsculo, sem espaços)", () => {
  assert.equal(normalizeEmail("  Joao.Silva@Gmail.COM "), "joao.silva@gmail.com");
});

test("e-mail inválido vira null", () => {
  for (const v of ["", "joao", "@gmail.com", "joao@", "jo ao@x.com", "a@b", null, 42, "x".repeat(250) + "@a.com"]) {
    assert.equal(normalizeEmail(v), null, String(v));
  }
});
