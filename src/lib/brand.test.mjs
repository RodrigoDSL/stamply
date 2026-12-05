// Rodar: node --experimental-strip-types --test src/lib/brand.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { programForRestaurant } from "./brand.ts";

const progA = { id: "pA", restaurant_id: "unidadeA", brand_id: "marca1", is_default: true };
const progOutra = { id: "pX", restaurant_id: "lojaX", brand_id: "marca2", is_default: true };

test("unidade B sem programa próprio usa o programa da marca (criado pela unidade A)", () => {
  const unidadeB = { id: "unidadeB", brand_id: "marca1" };
  assert.equal(programForRestaurant([progOutra, progA], unidadeB)?.id, "pA");
});

test("loja de outra marca não pega o programa alheio", () => {
  assert.equal(programForRestaurant([progA], { id: "lojaX", brand_id: "marca2" }), null);
});

test("só considera o programa padrão", () => {
  const naoPadrao = { ...progA, id: "pA2", is_default: false };
  assert.equal(programForRestaurant([naoPadrao], { id: "unidadeA", brand_id: "marca1" }), null);
});
