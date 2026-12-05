// Rodar: node --experimental-strip-types --test src/lib/prompts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { pushAvailability } from "./prompts.ts";

const desktop = { hasServiceWorker: true, hasPushManager: true, hasNotification: true, permission: "default", ios: false, standalone: false, vapidKey: "BKey" };

test("navegador com suporte e permissão ainda não pedida: pode perguntar", () => {
  assert.equal(pushAvailability(desktop), "ask");
});

// Review Focus 5
test("permissão negada: nunca pergunta de novo (sem loop)", () => {
  assert.equal(pushAvailability({ ...desktop, permission: "denied" }), "denied");
});

test("permissão já concedida: só assina, sem convite", () => {
  assert.equal(pushAvailability({ ...desktop, permission: "granted" }), "granted");
});

test("iPhone fora do app instalado: pedir para instalar primeiro", () => {
  const safari = { ...desktop, ios: true, standalone: false, hasPushManager: false, hasNotification: false };
  assert.equal(pushAvailability(safari), "install-first");
});

test("iPhone com o app instalado (iOS 16.4+): pode perguntar", () => {
  assert.equal(pushAvailability({ ...desktop, ios: true, standalone: true }), "ask");
});

test("iPhone instalado mas iOS antigo (sem PushManager): sem suporte", () => {
  assert.equal(pushAvailability({ ...desktop, ios: true, standalone: true, hasPushManager: false }), "unsupported");
});

test("sem service worker, sem Notification ou sem chave pública VAPID: sem suporte", () => {
  assert.equal(pushAvailability({ ...desktop, hasServiceWorker: false }), "unsupported");
  assert.equal(pushAvailability({ ...desktop, hasNotification: false }), "unsupported");
  assert.equal(pushAvailability({ ...desktop, vapidKey: "" }), "unsupported");
});

import { dismissedRecently } from "./prompts.ts";

test("recusa recente: esconde o convite por 7 dias, depois volta", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  assert.equal(dismissedRecently(null, now), false);
  assert.equal(dismissedRecently("2026-12-09T12:00:00Z", now), true); // 1 dia
  assert.equal(dismissedRecently("2026-12-03T12:00:01Z", now), true); // 6 dias e 23:59:59
  assert.equal(dismissedRecently("2026-12-03T12:00:00Z", now), false); // 7 dias exatos
  assert.equal(dismissedRecently("lixo", now), false);
});

test("recusa com data no futuro (relógio adiantado) não bloqueia para sempre", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  assert.equal(dismissedRecently("2027-06-01T00:00:00Z", now), false);
});
