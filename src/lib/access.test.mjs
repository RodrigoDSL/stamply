// Rodar: node --experimental-strip-types --test src/lib/access.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { canOpen, homeForRole, isAdmin, pickRole, roleWithPin, STAFF_HOME } from "./access.ts";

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
  assert.equal(STAFF_HOME, "/restaurant/caixa");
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

test("gerente abre todo o painel, menos as boas-vindas do dono", () => {
  for (const p of ["/restaurant", "/restaurant/clientes", "/restaurant/campanhas", "/restaurant/relatorios", "/restaurant/configuracoes", "/restaurant/qr-venda", "/restaurant/validar"]) {
    assert.equal(canOpen("manager", p), true, p);
  }
  assert.equal(canOpen("manager", "/restaurant/boas-vindas"), false);
  assert.equal(canOpen("manager", "/app"), false);
  assert.equal(homeForRole("manager"), "/restaurant");
  assert.equal(isAdmin("manager"), true);
  assert.equal(isAdmin("restaurant"), true);
  assert.equal(isAdmin("staff"), false);
});

test("funcionário abre o Modo Caixa", () => {
  assert.equal(canOpen("staff", "/restaurant/caixa"), true);
});

test("com PIN vale o cargo da pessoa, nunca acima da conta do aparelho", () => {
  for (const account of ["restaurant", "manager"]) {
    assert.equal(roleWithPin(account, "manager"), "manager");
    assert.equal(roleWithPin(account, "cashier"), "staff");
    assert.equal(roleWithPin(account, null), "staff");
  }
  assert.equal(roleWithPin("staff", "manager"), "staff");
});
