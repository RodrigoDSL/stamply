// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { alertHtml, errorRow, reportError, shouldAlert } from "./monitor.ts";

test("errorRow corta textos longos e usa a pilha como detalhe", () => {
  const e = new Error("x".repeat(900));
  const r = errorRow("send-campaign", e);
  assert.equal(r.message.length, 500);
  assert.equal(r.source, "function");
  assert.ok(r.detail?.includes("Error"));
});

test("errorRow aceita erro que não é Error", () => {
  assert.equal(errorRow("f", "falhou").message, "falhou");
  assert.equal(errorRow("f", { message: "pg", code: "42P01" }).detail, "code 42P01");
});

test("reportError nunca lança", async () => {
  const boom = { from: () => ({ insert: () => { throw new Error("db fora"); } }) };
  await reportError(boom, "f", new Error("x"));
  const rows = [];
  await reportError({ from: () => ({ insert: async (r) => { rows.push(r); return { error: null }; } }) }, "g", new Error("y"), "job");
  assert.equal(rows[0].source, "job");
});

test("alerta quando não está operacional ou com muitos erros", () => {
  const base = { status: "operational", daily_jobs: { state: "ok" }, errors: { last_24h: 3 } };
  assert.equal(shouldAlert(base), false);
  assert.equal(shouldAlert({ ...base, status: "degraded" }), true);
  assert.equal(shouldAlert({ ...base, errors: { last_24h: 20 } }), true);
});

test("alertHtml escapa a mensagem", () => {
  const html = alertHtml({ status: "degraded", daily_jobs: { state: "late" }, errors: { last_24h: 1 } },
    [{ source: "web", where_: "/app", message: "<script>", total: 2, last_at: "" }], "https://x.app");
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("https://x.app/status"));
});
