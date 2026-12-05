// Rodar: node --experimental-strip-types --test src/lib/counterKit.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { kitReward, storeLink } from "./counterKit.ts";

const r = (name, stamps_cost, is_active = true) => ({ name, stamps_cost, is_active });

test("cartaz usa a recompensa ativa mais barata", () => {
  assert.deepEqual(kitReward([r("Bolo", 15), r("Café", 8), r("Combo", 5, false)]), { name: "Café", stamps: 8 });
});

test("sem recompensa ativa: null", () => {
  assert.equal(kitReward([r("Combo", 5, false)]), null);
  assert.equal(kitReward([]), null);
});

test("link da loja sem barra dupla", () => {
  assert.equal(storeLink("https://stamply.app/", "cafe-grao"), "https://stamply.app/app/loja/cafe-grao");
  assert.equal(storeLink("https://stamply.app", "cafe-grao"), "https://stamply.app/app/loja/cafe-grao");
});
