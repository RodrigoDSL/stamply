import test from "node:test";
import assert from "node:assert/strict";
import { doorOf, loginOf } from "./door.ts";

test("cliente entra pela porta do cliente; dono, gerente e caixa, pela da loja", () => {
  assert.equal(doorOf("customer"), "customer");
  for (const r of ["restaurant", "manager", "staff"]) assert.equal(doorOf(r), "restaurant");
  assert.equal(loginOf("customer"), "/login");
  assert.equal(loginOf("restaurant"), "/restaurant/login");
});
