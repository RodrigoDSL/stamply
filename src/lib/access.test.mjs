// Rodar: node --experimental-strip-types --test src/lib/access.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { canOpen, homeForRole, pickRole, STAFF_HOME } from "./access.ts";

test("funcionário só abre QR de venda e validar resgate", () => {
  assert.equal(canOpen("staff", "/restaurant/qr-venda"), true);
  assert.equal(canOpen("staff", "/restaurant/validar"), true);
  for (const p of ["/restaurant", "/restaurant/clientes", "/restaurant/campanhas", "/restaurant/relatorios", "/restaurant/configuracoes", "/restaurant/boas-vindas", "/restaurant/qr-vendas", "/app"]) {
    assert.equal(canOpen("staff", p), false, p);
  }
});

test("dono abre tudo do painel; cliente nada do painel", () => {
  assert.equal(canOpen("restaurant", "/restaurant/clientes"), true);
  assert.equal(canOpen("customer", "/restaurant/qr-venda"), false);
});

test("página inicial por papel", () => {
  assert.equal(homeForRole("staff"), STAFF_HOME);
  assert.equal(STAFF_HOME, "/restaurant/qr-venda");
  assert.equal(homeForRole("restaurant"), "/restaurant");
  assert.equal(homeForRole("customer"), "/app");
  assert.equal(homeForRole(null), "/app");
});

test("papel: dono > funcionário > cliente", () => {
  assert.equal(pickRole(["customer", "staff"]), "staff");
  assert.equal(pickRole(["staff", "restaurant"]), "restaurant");
  assert.equal(pickRole(["customer"]), "customer");
  assert.equal(pickRole(["admin"]), null);
});
