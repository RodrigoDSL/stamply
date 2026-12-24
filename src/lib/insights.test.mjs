// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { curlExample, daysLate, describeFraud, isValidWebhookUrl, npsBand, npsFollowUp, npsLevel, rhythm, whatsappLink } from "./insights.ts";

test("ritmo e atraso do cliente", () => {
  assert.equal(rhythm({ visits: 1, avg_gap_days: null }), "veio uma vez");
  assert.equal(rhythm({ visits: 4, avg_gap_days: 7.2 }), "vinha a cada 7 dias");
  assert.equal(rhythm({ visits: 9, avg_gap_days: 0.6 }), "vinha todo dia");
  assert.equal(daysLate({ visits: 4, avg_gap_days: 7, recency_days: 40 }), 26);
  assert.equal(daysLate({ visits: 4, avg_gap_days: 20, recency_days: 50 }), 10);
  assert.equal(daysLate({ visits: 1, avg_gap_days: null, recency_days: 20 }), 0);
});

test("alertas explicados em português", () => {
  assert.deepEqual(describeFraud({ kind: "staff_volume", detail: { stamps: 25, avg_14d: 2.5 }, staff: "joao@loja.com", customer: null }),
    { title: "Volume fora do normal", text: "joao@loja.com entregou 25 selos no dia; a média é 2.5 por dia." });
  assert.match(describeFraud({ kind: "self_stamp", detail: { times: 1 }, staff: null, customer: null }).text, /Um funcionário .* 1 vez\./);
  assert.match(describeFraud({ kind: "staff_favorite", detail: { times_7d: 7 }, staff: "Dono", customer: "Ana" }).text, /Dono deu selo para Ana 7 vezes/);
});

test("faixas do NPS", () => {
  assert.equal(npsBand(10), "promoter");
  assert.equal(npsBand(7), "passive");
  assert.equal(npsBand(6), "detractor");
  assert.equal(npsLevel(null).label, "Sem respostas");
  assert.equal(npsLevel(-10).tone, "error");
  assert.equal(npsLevel(30).tone, "warn");
  assert.equal(npsLevel(80).label, "Excelente");
  assert.equal(npsFollowUp(null), "");
  assert.equal(npsFollowUp(3), "Poxa. O que deu errado?");
});

test("link de WhatsApp só com telefone válido", () => {
  assert.equal(whatsappLink("(11) 98888-7777", "Oi"), "https://wa.me/5511988887777?text=Oi");
  assert.equal(whatsappLink("5511988887777", "a b"), "https://wa.me/5511988887777?text=a%20b");
  assert.equal(whatsappLink(null, "x"), null);
  assert.equal(whatsappLink("123", "x"), null);
});

test("URL do webhook", () => {
  assert.equal(isValidWebhookUrl("https://pdv.example.com/hook"), true);
  assert.equal(isValidWebhookUrl("http://pdv.example.com/hook"), false);
  assert.equal(isValidWebhookUrl("https://192.168.0.10/x"), false);
  assert.equal(isValidWebhookUrl("https://localhost:3000"), false);
  assert.equal(isValidWebhookUrl("não é url"), false);
});

test("exemplo de chamada", () => {
  assert.match(curlExample("https://x.supabase.co/functions/v1"), /^curl -X POST https:\/\/x\.supabase\.co\/functions\/v1\/partner-api\/v1\/sale-qr/);
});
