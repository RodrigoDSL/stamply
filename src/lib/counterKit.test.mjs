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

import { KIT_FORMATS, shareText, wrapLines } from "./counterKit.ts";

test("texto de divulgação tem loja, prêmio e link", () => {
  const t = shareText("Café Grão", { name: "um café grátis", stamps: 8 }, "https://x.app/app/loja/cafe");
  assert.ok(t.includes("Café Grão") && t.includes("8 selos") && t.includes("um café grátis") && t.endsWith("https://x.app/app/loja/cafe"));
  assert.ok(shareText("A", { name: "b", stamps: 1 }, "l").includes("1 selo "));
});

test("quebra de linhas respeita a largura", () => {
  assert.deepEqual(wrapLines("Junte selos e ganhe um café grátis", 12), ["Junte selos", "e ganhe um", "café grátis"]);
  assert.deepEqual(wrapLines("", 10), []);
});

test("cinco formatos, só o post não é impresso", () => {
  assert.equal(KIT_FORMATS.length, 5);
  assert.deepEqual(KIT_FORMATS.filter((f) => !f.page).map((f) => f.value), ["post"]);
});
