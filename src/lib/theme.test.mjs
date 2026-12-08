// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_KEY, isCustomerPath, readTheme, resolveTheme } from "./theme.ts";

test("escolha salva: claro, escuro ou seguir o celular (padrão)", () => {
  const store = (v) => ({ getItem: (k) => (k === THEME_KEY ? v : null) });
  assert.equal(readTheme(store("dark")), "dark");
  assert.equal(readTheme(store("light")), "light");
  assert.equal(readTheme(store("system")), "system");
  assert.equal(readTheme(store("roxo")), "system");
  assert.equal(readTheme(store(null)), "system");
  assert.equal(readTheme({ getItem: () => { throw new Error("bloqueado"); } }), "system");
});

test("seguir o celular usa a preferência do aparelho", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("o tema vale só na área do cliente", () => {
  assert.equal(isCustomerPath("/app"), true);
  assert.equal(isCustomerPath("/app/perfil"), true);
  assert.equal(isCustomerPath("/apple"), false);
  assert.equal(isCustomerPath("/restaurant"), false);
  assert.equal(isCustomerPath("/"), false);
});
