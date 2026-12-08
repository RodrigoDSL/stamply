// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignConditions, campaignFormProblem, campaignProblem, weekdayInTz } from "./stampCampaigns.ts";

const base = { is_active: true, starts_at: null, ends_at: null, weekdays: null, min_amount: null };
const tue = new Date("2026-12-08T15:00:00Z"); // terça em São Paulo

test("dia da semana no fuso da loja", () => {
  assert.equal(weekdayInTz(tue, "America/Sao_Paulo"), 2);
  assert.equal(weekdayInTz(new Date("2026-12-09T02:00:00Z"), "America/Sao_Paulo"), 2); // 23h de terça
});

test("regra igual à do banco", () => {
  assert.equal(campaignProblem(base, null, tue), null);
  assert.equal(campaignProblem({ ...base, is_active: false }, null, tue), "campaign_invalid");
  assert.equal(campaignProblem({ ...base, min_amount: 50 }, 30, tue), "campaign_min_amount");
  assert.equal(campaignProblem({ ...base, min_amount: 50 }, null, tue), "campaign_min_amount");
  assert.equal(campaignProblem({ ...base, min_amount: 50 }, 50, tue), null);
  assert.equal(campaignProblem({ ...base, weekdays: [5] }, null, tue), "campaign_not_today");
  assert.equal(campaignProblem({ ...base, weekdays: [2] }, null, tue), null);
  assert.equal(campaignProblem({ ...base, starts_at: "2026-12-09T00:00:00Z" }, null, tue), "campaign_not_today");
  assert.equal(campaignProblem({ ...base, ends_at: "2026-12-08T10:00:00Z" }, null, tue), "campaign_not_today");
});

test("formulário do lojista", () => {
  const ok = { name: "Acima de 50", rule_text: "Compras acima de R$50", goal: 10, reward_name: "Whopper", voucher_days: 30,
    min_amount: 50, max_per_customer: null, weekdays: null, starts_at: null, ends_at: null };
  assert.equal(campaignFormProblem(ok), null);
  assert.match(campaignFormProblem({ ...ok, goal: 1 }), /2 a 50/);
  assert.match(campaignFormProblem({ ...ok, weekdays: [] }), /dia/);
  assert.match(campaignFormProblem({ ...ok, min_amount: 0 }), /maior que zero/);
  assert.match(campaignFormProblem({ ...ok, starts_at: "2026-12-10", ends_at: "2026-12-09" }), /depois/);
});

test("condições em texto", () => {
  const s = campaignConditions({ min_amount: 50, weekdays: [5, 1], starts_at: null, ends_at: null });
  assert.match(s, /^Acima de R\$\s?50,00 · Seg, Sex$/);
  assert.equal(campaignConditions({ min_amount: null, weekdays: null, starts_at: null, ends_at: null }), "");
});
