import test from "node:test";
import assert from "node:assert/strict";
import { audienceOf, SITES } from "./site.ts";

test("cada caminho pertence a um público só", () => {
  for (const p of ["/", "/parceiros", "/parceiros/ajuda", "/restaurant", "/restaurant/login"]) assert.equal(audienceOf(p), "partner", p);
  for (const p of ["/clientes", "/login", "/app/selos", "/ajuda", "/parceirosx", "/restaurantes", "/loja/parceiros"]) assert.equal(audienceOf(p), "customer", p);
});

test("os endereços de cada site ficam no próprio público", () => {
  for (const [who, s] of Object.entries(SITES)) {
    for (const p of [s.home, s.login, s.signup, s.help]) assert.equal(audienceOf(p), who, p);
  }
});
