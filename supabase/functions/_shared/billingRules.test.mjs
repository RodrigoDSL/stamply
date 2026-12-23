// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { asaasBase, monthlyValue, parseAsaasEvent, sameToken, validDocument, PLAN_IDS } from "./billingRules.ts";

test("endereço do Asaas por ambiente (sandbox é o padrão)", () => {
  assert.equal(asaasBase("production"), "https://api.asaas.com/v3");
  assert.equal(asaasBase("sandbox"), "https://api-sandbox.asaas.com/v3");
  assert.equal(asaasBase(undefined), "https://api-sandbox.asaas.com/v3");
});

test("token do webhook: igual passa, diferente ou vazio não", () => {
  assert.equal(sameToken("abc123", "abc123"), true);
  assert.equal(sameToken("abc124", "abc123"), false);
  assert.equal(sameToken("abc", "abc123"), false);
  assert.equal(sameToken(null, "abc123"), false);
  assert.equal(sameToken("", ""), false);
  assert.equal(sameToken("x", undefined), false);
});

test("evento do Asaas", () => {
  assert.deepEqual(
    parseAsaasEvent({ id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: "pay_1", subscription: "sub_1", dueDate: "2026-12-10" } }),
    { id: "evt_1", event: "PAYMENT_RECEIVED", subscriptionId: "sub_1", dueDate: "2026-12-10" }
  );
  assert.deepEqual(
    parseAsaasEvent({ id: "evt_2", event: "SUBSCRIPTION_DELETED", subscription: { id: "sub_9" } }),
    { id: "evt_2", event: "SUBSCRIPTION_DELETED", subscriptionId: "sub_9", dueDate: null }
  );
  assert.equal(parseAsaasEvent({ event: "PAYMENT_RECEIVED" }), null);
  assert.equal(parseAsaasEvent("lixo"), null);
  assert.equal(parseAsaasEvent(null), null);
  assert.equal(parseAsaasEvent({ id: "e", event: "X", payment: { dueDate: "10/12/2026" } }).dueDate, null);
});

test("CPF e CNPJ", () => {
  assert.equal(validDocument("529.982.247-25"), "52998224725");
  assert.equal(validDocument("529.982.247-24"), null);
  assert.equal(validDocument("111.111.111-11"), null);
  assert.equal(validDocument("11.222.333/0001-81"), "11222333000181");
  assert.equal(validDocument("11.222.333/0001-80"), null);
  assert.equal(validDocument("123"), null);
});

test("planos", () => {
  assert.deepEqual([...PLAN_IDS], ["essencial", "pro"]);
});

test("valor mensal: Pro soma R$ 49 por unidade extra; Essencial não", () => {
  assert.equal(monthlyValue("pro", 14900, 1), 149);
  assert.equal(monthlyValue("pro", 14900, 3), 247);
  assert.equal(monthlyValue("essencial", 7900, 3), 79);
  assert.equal(monthlyValue("pro", 14900, 0), 149);
});

import { firstDueDate, openInvoice, statusOnSubscribe } from "./billingRules.ts";
const NOW = new Date("2026-12-23T12:00:00Z");
test("assinar de novo depois de cancelar deixa de ser cancelado (evita assinatura dupla)", () => {
  assert.equal(statusOnSubscribe({ status: "canceled", paid_until: "2026-11-01T00:00:00Z", trial_ends_at: "2026-10-01T00:00:00Z" }, NOW), "active");
  assert.equal(statusOnSubscribe({ status: "canceled", paid_until: null, trial_ends_at: "2026-10-01T00:00:00Z" }, NOW), "active");
  assert.equal(statusOnSubscribe({ status: "canceled", paid_until: null, trial_ends_at: "2026-12-30T00:00:00Z" }, NOW), "trialing");
  assert.equal(statusOnSubscribe({ status: "trialing", trial_ends_at: "2026-12-30T00:00:00Z" }, NOW), "trialing");
  assert.equal(statusOnSubscribe(null, NOW), "trialing");
});
test("primeira cobrança respeita o teste e o período já pago", () => {
  assert.equal(firstDueDate({ status: "trialing", trial_ends_at: "2026-12-30T00:00:00Z" }, NOW), "2026-12-30");
  assert.equal(firstDueDate({ status: "canceled", paid_until: "2027-01-10T00:00:00Z", trial_ends_at: "2026-10-01T00:00:00Z" }, NOW), "2027-01-10");
  assert.equal(firstDueDate({ status: "canceled", paid_until: "2026-11-01T00:00:00Z" }, NOW), "2026-12-23");
  assert.equal(firstDueDate(null, NOW), "2026-12-23");
});
test("fatura em aberto: a mais antiga pendente ou vencida", () => {
  assert.equal(openInvoice([{ status: "RECEIVED", dueDate: "2026-10-01", invoiceUrl: "a" }, { status: "PENDING", dueDate: "2027-01-01", invoiceUrl: "c" }, { status: "OVERDUE", dueDate: "2026-12-01", invoiceUrl: "b" }]), "b");
  assert.equal(openInvoice([{ status: "RECEIVED", invoiceUrl: "a" }]), null);
});
