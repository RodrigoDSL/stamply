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

// ---------- Tarefa 8: convite de instalação ----------
import { shouldShowInstallInvite } from "./prompts.ts";

const base = { installed: false, hasStamp: true, dismissedAt: null, now: new Date("2026-12-10T12:00:00Z"), canPrompt: true, ios: false, pushWanted: false };

test("convite de instalação: só depois do primeiro selo", () => {
  assert.equal(shouldShowInstallInvite({ ...base, hasStamp: false }), false);
  assert.equal(shouldShowInstallInvite(base), true);
});

test("convite de instalação: nunca com o app já instalado", () => {
  assert.equal(shouldShowInstallInvite({ ...base, installed: true }), false);
});

test("convite de instalação: recusado volta só depois de 7 dias", () => {
  assert.equal(shouldShowInstallInvite({ ...base, dismissedAt: "2026-12-05T12:00:00Z" }), false);
  assert.equal(shouldShowInstallInvite({ ...base, dismissedAt: "2026-12-03T12:00:00Z" }), true);
});

test("convite de instalação: um convite por vez, o de avisos tem a vez", () => {
  assert.equal(shouldShowInstallInvite({ ...base, pushWanted: true }), false);
});

test("convite de instalação: sem o evento do navegador só aparece no iPhone (passo a passo)", () => {
  assert.equal(shouldShowInstallInvite({ ...base, canPrompt: false }), false);
  assert.equal(shouldShowInstallInvite({ ...base, canPrompt: false, ios: true }), true);
});
