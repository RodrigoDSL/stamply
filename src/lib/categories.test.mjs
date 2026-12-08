// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORY_LABELS, SYSTEM_CATEGORIES, categoryLabel, systemCategory } from "./categories.ts";

test("lista fixa do sistema, no estilo dos apps de delivery", () => {
  assert.deepEqual(SYSTEM_CATEGORIES.map((c) => c.label), [
    "Restaurantes", "Lanches", "Pizza", "Japonesa", "Cafés", "Padarias", "Doces e sorvetes", "Açaí", "Bares",
    "Barbearias", "Pet shop", "Academias", "Assistência técnica", "Outros"
  ]);
  assert.equal(CATEGORY_LABELS.length, SYSTEM_CATEGORIES.length);
});

test("categoria antiga escrita pela loja vira a do sistema", () => {
  assert.equal(systemCategory("Restaurante"), "restaurantes");
  assert.equal(systemCategory("Hamburgueria"), "lanches");
  assert.equal(systemCategory("lanchonete"), "lanches");
  assert.equal(systemCategory("Pizzaria"), "pizza");
  assert.equal(systemCategory("Japonês"), "japonesa");
  assert.equal(systemCategory("Cafeteria"), "cafes");
  assert.equal(systemCategory("Doceria"), "doces");
  assert.equal(systemCategory("Sorveteria"), "doces");
  assert.equal(systemCategory("Barbearia"), "barbearias");
  assert.equal(systemCategory("PET SHOP"), "petshop");
  assert.equal(systemCategory("Academia"), "academias");
  assert.equal(systemCategory("Assistencia tecnica"), "assistencia");
});

test("o próprio nome do sistema e valores desconhecidos", () => {
  assert.equal(systemCategory("Doces e sorvetes"), "doces");
  assert.equal(systemCategory("Cafés"), "cafes");
  assert.equal(systemCategory("Loja de roupas da Ana"), "outros");
  assert.equal(systemCategory(""), "outros");
  assert.equal(systemCategory(null), "outros");
  assert.equal(categoryLabel("Hamburgueria"), "Lanches");
});
