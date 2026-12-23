import { test } from "node:test";
import assert from "node:assert/strict";
import { storeBilling, storeHealth } from "./adminView.ts";

const now = new Date("2026-12-24T12:00:00Z");
const base = { id: "1", name: "L", slug: "l", city: null, category: null, created_at: "2026-01-01T00:00:00Z", is_active: true,
  plan: "pro", status: "active", trial_ends_at: null, paid_until: "2027-01-10T00:00:00Z", last_stamp_at: "2026-12-20T00:00:00Z", stamps_30d: 10, customers: 3 };

test("saúde da loja", () => {
  assert.equal(storeHealth(base, now), "ativa");
  assert.equal(storeHealth({ ...base, last_stamp_at: "2026-11-01T00:00:00Z" }, now), "parada");
  assert.equal(storeHealth({ ...base, last_stamp_at: null, created_at: "2026-12-20T00:00:00Z" }, now), "nova");
  assert.equal(storeHealth({ ...base, last_stamp_at: null }, now), "parada");
  assert.equal(storeHealth({ ...base, is_active: false }, now), "inativa");
});
test("situação da cobrança", () => {
  assert.equal(storeBilling(base, now), "pagante");
  assert.equal(storeBilling({ ...base, paid_until: "2026-12-01T00:00:00Z" }, now), "vencida");
  assert.equal(storeBilling({ ...base, status: "trialing", trial_ends_at: "2026-12-30T00:00:00Z" }, now), "teste");
  assert.equal(storeBilling({ ...base, status: "trialing", trial_ends_at: "2026-12-01T00:00:00Z" }, now), "vencida");
  assert.equal(storeBilling({ ...base, status: "canceled" }, now), "cancelada");
  assert.equal(storeBilling({ ...base, status: null }, now), "sem plano");
});
