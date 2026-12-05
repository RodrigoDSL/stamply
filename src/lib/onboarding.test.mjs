// Rodar: node --experimental-strip-types --test src/lib/onboarding.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { onboardingSteps, shouldShowWizard, hasAddressOf, WIZARD_SKIP_KEY } from "./onboarding.ts";

const fresh = { activeRewards: 0, hasCover: false, hasSchedule: false, hasAddress: false, stampsGiven: 0 };
const ids = (steps) => steps.map((s) => s.id);
const done = (steps) => steps.filter((s) => s.done).map((s) => s.id);

test("sempre 5 passos, nesta ordem", () => {
  assert.deepEqual(ids(onboardingSteps(fresh)), ["reward", "cover", "schedule", "address", "firstStamp"]);
});

test("loja nova: nada feito e o assistente aparece", () => {
  assert.deepEqual(done(onboardingSteps(fresh)), []);
  assert.equal(shouldShowWizard(fresh, false), true);
});

test("quem pulou o assistente não é levado de novo", () => {
  assert.equal(shouldShowWizard(fresh, true), false);
});

test("com recompensa ativa: passo feito e sem assistente", () => {
  const i = { ...fresh, activeRewards: 1 };
  assert.deepEqual(done(onboardingSteps(i)), ["reward"]);
  assert.equal(shouldShowWizard(i, false), false);
});

test("tudo pronto menos o primeiro selo: 4 de 5", () => {
  const i = { activeRewards: 2, hasCover: true, hasSchedule: true, hasAddress: true, stampsGiven: 0 };
  assert.deepEqual(done(onboardingSteps(i)), ["reward", "cover", "schedule", "address"]);
});

test("textos e destinos fixos do primeiro passo e do último", () => {
  const s = onboardingSteps(fresh);
  assert.deepEqual(s[0], { id: "reward", done: false, title: "Primeira recompensa", why: "Sem prêmio, sua loja não aparece para os clientes.", to: "/restaurant/boas-vindas" });
  assert.equal(s[4].to, "/restaurant/qr-venda");
});

test("endereço: texto ou coordenada contam; texto em branco não", () => {
  assert.equal(hasAddressOf({ address: "Rua X, 10", latitude: null }), true);
  assert.equal(hasAddressOf({ address: "  ", latitude: null }), false);
  assert.equal(hasAddressOf({ address: null, latitude: -23.5 }), true);
  assert.equal(hasAddressOf({ address: null }), false);
});

test("chave do 'pular' é por loja", () => {
  assert.equal(WIZARD_SKIP_KEY("abc"), "stamply.onboarding.skip.abc");
});
