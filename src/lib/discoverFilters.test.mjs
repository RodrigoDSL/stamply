// Rodar: node --experimental-strip-types --test src/lib/discoverFilters.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { filterAndSort } from "./discoverFilters.ts";

const SP = "America/Sao_Paulo";
const MON_NOON = new Date("2026-12-07T15:00:00Z"); // segunda 12:00 em SP
const allDay = { mon: { open: "08:00", close: "22:00" } };
const evening = { mon: { open: "18:00", close: "23:00" } };

const item = (o) => ({ id: o.name, category: "Café", schedule: allDay, timeZone: SP, distanceKm: null, availableRewards: 0, activeRewards: 1, ...o });
const NONE = { openNow: false, category: null, withReward: false, maxKm: null };
const names = (list) => list.map((s) => s.name);

test("'aberto agora' esconde loja fechada", () => {
  const list = [item({ name: "Aberta" }), item({ name: "Só à noite", schedule: evening }), item({ name: "Sem horário", schedule: null })];
  assert.deepEqual(names(filterAndSort(list, { ...NONE, openNow: true }, MON_NOON)), ["Aberta"]);
});

test("sem 'aberto agora', lojas fechadas continuam na lista", () => {
  const list = [item({ name: "Aberta" }), item({ name: "Só à noite", schedule: evening })];
  assert.equal(filterAndSort(list, NONE, MON_NOON).length, 2);
});

test("'aberto agora' usa o fuso de cada loja", () => {
  // 21:30 em Lisboa (UTC+0) = 18:30 em SP: a loja de SP com turno 18–23 está aberta, a de Lisboa com turno 08–21 fechada
  const now = new Date("2026-12-07T21:30:00Z");
  const list = [
    item({ name: "SP", schedule: evening }),
    item({ name: "Lisboa", schedule: { mon: { open: "08:00", close: "21:00" } }, timeZone: "Europe/Lisbon" })
  ];
  assert.deepEqual(names(filterAndSort(list, { ...NONE, openNow: true }, now)), ["SP"]);
});

test("'com prêmio' só mantém availableRewards > 0", () => {
  const list = [item({ name: "Sem", availableRewards: 0 }), item({ name: "Com", availableRewards: 2 })];
  assert.deepEqual(names(filterAndSort(list, { ...NONE, withReward: true }, MON_NOON)), ["Com"]);
});

test("categoria filtra; null mostra todas", () => {
  const list = [item({ name: "Café A" }), item({ name: "Pizza", category: "Pizzaria" })];
  assert.deepEqual(names(filterAndSort(list, { ...NONE, category: "Pizzaria" }, MON_NOON)), ["Pizza"]);
  assert.equal(filterAndSort(list, NONE, MON_NOON).length, 2);
});

test("ordena: prêmio disponível primeiro, depois distância crescente, sem distância no fim", () => {
  const list = [
    item({ name: "Longe sem prêmio", distanceKm: 4 }),
    item({ name: "Sem distância", distanceKm: null }),
    item({ name: "Perto sem prêmio", distanceKm: 0.5 }),
    item({ name: "Longe com prêmio", distanceKm: 3, availableRewards: 1 }),
    item({ name: "Perto com prêmio", distanceKm: 1, availableRewards: 1 })
  ];
  assert.deepEqual(names(filterAndSort(list, NONE, MON_NOON)), [
    "Perto com prêmio", "Longe com prêmio", "Perto sem prêmio", "Longe sem prêmio", "Sem distância"
  ]);
});

test("empate de prêmio e distância: ordem alfabética (pt-BR, ignora acento)", () => {
  const list = [item({ name: "Zé Café" }), item({ name: "Árvore" }), item({ name: "Bolo" })];
  assert.deepEqual(names(filterAndSort(list, NONE, MON_NOON)), ["Árvore", "Bolo", "Zé Café"]);
});

test("maxKm ativo: remove lojas além do raio e lojas sem distância", () => {
  const list = [item({ name: "1km", distanceKm: 1 }), item({ name: "4km", distanceKm: 4 }), item({ name: "Sem", distanceKm: null })];
  assert.deepEqual(names(filterAndSort(list, { ...NONE, maxKm: 3 }, MON_NOON)), ["1km"]);
});

test("maxKm inclui a loja exatamente no limite", () => {
  assert.equal(filterAndSort([item({ name: "3km", distanceKm: 3 })], { ...NONE, maxKm: 3 }, MON_NOON).length, 1);
});

test("maxKm desligado: lojas sem distância não somem", () => {
  const list = [item({ name: "Sem", distanceKm: null }), item({ name: "10km", distanceKm: 10 })];
  assert.deepEqual(names(filterAndSort(list, NONE, MON_NOON)), ["10km", "Sem"]);
});

test("filtros combinam e campos extras do item são preservados", () => {
  const list = [
    item({ name: "Alvo", distanceKm: 2, availableRewards: 1, extra: 42 }),
    item({ name: "Fechada", distanceKm: 1, availableRewards: 1, schedule: evening }),
    item({ name: "Longe", distanceKm: 9, availableRewards: 1 })
  ];
  const out = filterAndSort(list, { openNow: true, category: "Café", withReward: true, maxKm: 5 }, MON_NOON);
  assert.deepEqual(names(out), ["Alvo"]);
  assert.equal(out[0].extra, 42);
});

test("não altera a lista recebida", () => {
  const list = [item({ name: "B", distanceKm: 2 }), item({ name: "A", distanceKm: 1 })];
  filterAndSort(list, NONE, MON_NOON);
  assert.deepEqual(names(list), ["B", "A"]);
});

test("loja sem recompensa ativa nunca aparece", () => {
  const list = [item({ name: "Vazia", activeRewards: 0 }), item({ name: "Pronta" })];
  assert.deepEqual(names(filterAndSort(list, NONE, MON_NOON)), ["Pronta"]);
  assert.deepEqual(names(filterAndSort(list, { ...NONE, openNow: true }, MON_NOON)), ["Pronta"]);
});
