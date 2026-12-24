import { test } from "node:test";
import assert from "node:assert/strict";
import { signupProblem } from "./signup.ts";

const ok = { mode: "signup", store: true, storeName: "Café Fictício", name: "Ana Teste", email: "ana@teste.invalid", password: "12345678" };

test("cadastro completo passa", () => assert.equal(signupProblem(ok), null));
test("loja sem nome não vira 'Meu restaurante'", () => assert.match(signupProblem({ ...ok, storeName: "  " }), /nome da loja/));
test("cliente não precisa de nome de loja", () => assert.equal(signupProblem({ ...ok, store: false, storeName: "" }), null));
test("sem nome, e-mail torto e senha curta", () => {
  assert.match(signupProblem({ ...ok, name: "" }), /seu nome/);
  assert.match(signupProblem({ ...ok, email: "ana@teste" }), /e-mail/);
  assert.match(signupProblem({ ...ok, password: "123" }), /8 caracteres/);
});
test("no login a senha curta antiga continua entrando", () => assert.equal(signupProblem({ ...ok, mode: "login", name: "", storeName: "", password: "123" }), null));
