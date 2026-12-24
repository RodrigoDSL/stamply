// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatPhone } from "./phone.ts";

test("celular e fixo com DDD ganham máscara", () => {
  assert.equal(formatPhone("11988887777"), "(11) 98888-7777");
  assert.equal(formatPhone("1133334444"), "(11) 3333-4444");
  assert.equal(formatPhone("+55 11 98888-7777"), "(11) 98888-7777");
  assert.equal(formatPhone("(85) 99999-0000"), "(85) 99999-0000");
});

test("formato desconhecido ou vazio volta como veio", () => {
  assert.equal(formatPhone("12345"), "12345");
  assert.equal(formatPhone(null), "");
  assert.equal(formatPhone(" +1 415 555 0100 "), "+1 415 555 0100");
});
