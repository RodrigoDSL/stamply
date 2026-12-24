// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerFor, daysLeft, formatPrice } from "./billing.ts";

const NOW = new Date("2026-12-06T12:00:00Z");
const base = { plan: "pro", plan_name: "Pro", price_cents: 14900, trial_ends_at: null, paid_until: null, has_subscription: false, is_owner: true };

test("dias restantes arredonda para cima e nunca é negativo", () => {
  assert.equal(daysLeft("2026-12-08T11:00:00Z", NOW), 2);
  assert.equal(daysLeft("2026-12-06T13:00:00Z", NOW), 1);
  assert.equal(daysLeft("2026-12-01T00:00:00Z", NOW), 0);
  assert.equal(daysLeft(null, NOW), 0);
});

test("faixa: teste acabando, atraso, bloqueado e nada", () => {
  assert.deepEqual(bannerFor({ ...base, state: "trialing", trial_ends_at: "2026-12-09T12:00:00Z" }, NOW),
    { tone: "info", text: "Seu teste grátis termina em 3 dias." });
  assert.deepEqual(bannerFor({ ...base, state: "trialing", trial_ends_at: "2026-12-07T00:00:00Z" }, NOW),
    { tone: "info", text: "Seu teste grátis termina em 1 dia." });
  assert.equal(bannerFor({ ...base, state: "trialing", trial_ends_at: "2026-12-10T13:00:00Z" }, NOW), null);
  assert.deepEqual(bannerFor({ ...base, state: "past_due", paid_until: "2026-12-04T12:00:00Z" }, NOW),
    { tone: "warn", text: "Pagamento em atraso. Regularize em até 5 dias para não bloquear o painel." });
  assert.deepEqual(bannerFor({ ...base, state: "blocked" }, NOW), {
    tone: "error",
    text: "Painel bloqueado: escolha um plano para voltar a gerar QR e enviar campanhas. Seus clientes continuam com os selos."
  });
  assert.equal(bannerFor({ ...base, state: "active" }, NOW), null);
});

test("preço em reais", () => {
  assert.equal(formatPrice(7900), "R$ 79,00");
  assert.equal(formatPrice(14900), "R$ 149,00");
});

test("bloqueado com assinatura criada: pede para pagar a fatura, não para escolher plano", () => {
  const b = bannerFor({ plan: "pro", plan_name: "Pro", price_cents: 14900, state: "blocked", trial_ends_at: null, paid_until: null, has_subscription: true, is_owner: true });
  assert.equal(b.tone, "error");
  assert.match(b.text, /pagar a fatura/);
});
