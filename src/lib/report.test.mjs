// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReport, dailyCsv, dayIn, daysBetween, lastDays } from "./report.ts";

const TZ = "America/Sao_Paulo";

test("dia no fuso da loja: 01h UTC ainda é o dia anterior em São Paulo", () => {
  assert.equal(dayIn("2026-06-11T01:30:00Z", TZ), "2026-06-10");
  assert.equal(dayIn("2026-06-11T04:00:00Z", TZ), "2026-06-11");
});

test("período: dias inclusivos e últimos N dias", () => {
  assert.deepEqual(daysBetween("2026-02-27", "2026-03-02"), ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  assert.deepEqual(lastDays(7, new Date("2026-06-11T01:30:00Z"), TZ), { from: "2026-06-04", to: "2026-06-10" });
});

const input = {
  movements: [
    { customer_id: "ana", kind: "earn", delta: 2, created_at: "2026-06-01T15:00:00Z" },
    { customer_id: "ana", kind: "earn", delta: 1, created_at: "2026-06-02T15:00:00Z" },
    { customer_id: "bia", kind: "earn", delta: 1, created_at: "2026-06-02T16:00:00Z" },
    { customer_id: "bia", kind: "birthday", delta: 3, created_at: "2026-06-02T12:00:00Z" },
    { customer_id: "bia", kind: "redeem", delta: -5, created_at: "2026-06-02T17:00:00Z" },
    { customer_id: "caio", kind: "earn", delta: 1, created_at: "2026-05-31T15:00:00Z" }, // fora do período
    { customer_id: "dani", kind: "earn", delta: 1, created_at: "2026-06-03T02:00:00Z" } // 02/06 23h em SP
  ],
  sales: [
    { amount: "35.50", stamps: 2, used_at: "2026-06-01T15:00:00Z" },
    { amount: null, stamps: 1, used_at: "2026-06-02T15:00:00Z" },
    { amount: 20, stamps: 1, used_at: null },
    { amount: 99, stamps: 1, used_at: "2026-05-01T15:00:00Z" }
  ],
  redemptions: [
    { reward_name: "Café", stamps_cost: 5, status: "confirmed", confirmed_at: "2026-06-02T17:00:00Z" },
    { reward_name: "Café", stamps_cost: 5, status: "confirmed", confirmed_at: "2026-06-01T17:00:00Z" },
    { reward_name: "Bolo", stamps_cost: 8, status: "confirmed", confirmed_at: "2026-06-02T18:00:00Z" },
    { reward_name: "Bolo", stamps_cost: 8, status: "pending", confirmed_at: null },
    { reward_name: "Bolo", stamps_cost: 8, status: "cancelled", confirmed_at: null }
  ],
  campaigns: [
    { title: "Velha", channel: "push", sent_at: "2026-05-01T12:00:00Z", recipients_count: 50 },
    { title: "Promo", channel: "email", sent_at: "2026-06-01T12:00:00Z", recipients_count: 10, email_sent: 8, email_failed: 2 },
    { title: "Rascunho", channel: "push", sent_at: null, recipients_count: 0 }
  ],
  firstVisits: [
    { customer_id: "ana", first_visit_at: "2026-01-10T12:00:00Z" },
    { customer_id: "bia", first_visit_at: "2026-06-02T16:00:00Z" },
    { customer_id: "dani", first_visit_at: "2026-06-03T02:00:00Z" }
  ],
  reviews: [
    { rating: 5, created_at: "2026-06-01T16:00:00Z" },
    { rating: 4, created_at: "2026-06-01T17:00:00Z" },
    { rating: 2, created_at: "2026-06-02T16:00:00Z" },
    { rating: 1, created_at: "2026-05-20T16:00:00Z" } // fora do período
  ]
};

test("totais do período", () => {
  const r = buildReport(input, "2026-06-01", "2026-06-02", TZ);
  assert.deepEqual(r.totals, {
    stampsEarned: 5, bonusStamps: 3, visits: 4, salesCount: 2, salesAmount: 35.5,
    activeCustomers: 3, newCustomers: 2, returningCustomers: 1,
    redemptions: 3, stampsRedeemed: 18, campaignsSent: 1, campaignRecipients: 10,
    reviews: 3, avgRating: 3.7
  });
});

test("série por dia inclui dias vazios e usa o fuso da loja", () => {
  const r = buildReport(input, "2026-06-01", "2026-06-03", TZ);
  assert.deepEqual(r.days.map((d) => [d.day, d.visits, d.stamps, d.redemptions, d.sales]), [
    ["2026-06-01", 1, 2, 1, 35.5],
    ["2026-06-02", 3, 6, 2, 0],
    ["2026-06-03", 0, 0, 0, 0]
  ]);
});

test("recompensas mais resgatadas e campanhas do período", () => {
  const r = buildReport(input, "2026-06-01", "2026-06-02", TZ);
  assert.deepEqual(r.topRewards, [{ name: "Café", count: 2 }, { name: "Bolo", count: 1 }]);
  assert.deepEqual(r.campaigns, [{ title: "Promo", channel: "email", sent_at: "2026-06-01T12:00:00Z", recipients: 10, email_sent: 8, email_failed: 2 }]);
});

test("período sem dados não quebra", () => {
  const r = buildReport({ movements: [], sales: [], redemptions: [], campaigns: [], firstVisits: [] }, "2026-06-01", "2026-06-01", TZ);
  assert.equal(r.totals.activeCustomers, 0);
  assert.equal(r.days.length, 1);
  assert.equal(r.totals.avgRating, null);
});

test("CSV diário em formato brasileiro", () => {
  const c = dailyCsv(buildReport(input, "2026-06-01", "2026-06-01", TZ));
  assert.deepEqual(c.headers, ["Dia", "Visitas", "Selos", "Resgates", "Vendas (R$)", "Avaliações", "Nota média"]);
  assert.deepEqual(c.rows, [["01/06/2026", 1, 2, 1, "35,50", 2, "4,5"]]);
});

test("1 visita por cliente por dia; todo bônus conta como selo", () => {
  const mv = (customer_id, kind, delta, created_at) => ({ customer_id, kind, delta, created_at });
  const r = buildReport({ ...input, movements: [
    mv("ana", "earn", 1, "2026-06-01T12:00:00Z"), mv("ana", "earn", 1, "2026-06-01T20:00:00Z"),
    mv("ana", "earn", 1, "2026-06-02T01:00:00Z"), // 22h do dia 01 em SP: mesma visita
    mv("ana", "earn", 1, "2026-06-02T12:00:00Z"), mv("bia", "earn", 1, "2026-06-01T12:00:00Z"),
    mv("ana", "tier", 1, "2026-06-01T12:00:00Z"), mv("ana", "referral", 2, "2026-06-01T12:00:00Z"),
    mv("ana", "challenge", 5, "2026-06-02T12:00:00Z"), mv("ana", "adjust", -4, "2026-06-02T12:00:00Z")
  ] }, "2026-06-01", "2026-06-02", TZ);
  assert.equal(r.totals.visits, 3);
  assert.deepEqual(r.days.map((d) => [d.visits, d.stamps]), [[2, 7], [1, 6]]);
  assert.equal(r.totals.stampsEarned, 5);
  assert.equal(r.totals.bonusStamps, 8);
});
