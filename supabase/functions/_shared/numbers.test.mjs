// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { nums, stripUnverified, violations } from "./numbers.ts";

const base = { title: "", message: "", how_it_works: "", duration_days: 14, expected_impact: "", kpis: [], rationale: "" };

test("nums lê formatos pt-BR", () => {
  assert.deepEqual(nums("1.234 clientes, 12,5% e 30 dias"), [1234, 12.5, 30]);
  assert.deepEqual(nums("sem números"), []);
});

test("texto ao cliente aceita inteiros pequenos de mecânica", () => {
  const s = { ...base, title: "Ganhe 1 selo extra", how_it_works: "das 14h às 17h" };
  assert.deepEqual(violations(s, []), []);
});

test("análise com número inventado é apontada; número dos dados passa", () => {
  const s = { ...base, expected_impact: "Trazer 87 clientes de volta", rationale: "Você tem 42 clientes inativos", kpis: ["retorno em 30 dias"] };
  assert.deepEqual(violations(s, [42]), [87]);
});

test("número grande no título fora dos dados é apontado", () => {
  assert.deepEqual(violations({ ...base, title: "500 selos grátis" }, []), [500]);
});

test("stripUnverified remove só a frase com número inventado", () => {
  const t = "Você tem 42 clientes ativos. Isso deve gerar 300 visitas. Vale tentar!";
  assert.equal(stripUnverified(t, [42]), "Você tem 42 clientes ativos. Vale tentar!");
});
