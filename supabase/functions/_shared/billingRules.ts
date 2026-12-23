/** Regras puras da cobrança pelo Asaas. Testadas com node --test. */

export const PLAN_IDS = ["essencial", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Endereço da API: sandbox, a não ser que ASAAS_ENV seja "production". */
export function asaasBase(env: string | undefined): string {
  return env === "production" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
}

/** Compara o token do cabeçalho asaas-access-token em tempo constante. */
export function sameToken(got: string | null | undefined, expected: string | undefined): boolean {
  if (!got || !expected) return false;
  let diff = got.length ^ expected.length;
  for (let i = 0; i < Math.max(got.length, expected.length); i++) {
    diff |= (got.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export type AsaasEvent = { id: string; event: string; subscriptionId: string | null; dueDate: string | null };

/** Lê o corpo do webhook; null = corpo sem id/evento. */
export function parseAsaasEvent(payload: unknown): AsaasEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as { id?: unknown; event?: unknown; payment?: Record<string, unknown>; subscription?: Record<string, unknown> };
  if (typeof p.id !== "string" || !p.id || typeof p.event !== "string" || !p.event) return null;
  const pay = p.payment ?? {};
  const sub = typeof pay.subscription === "string" ? pay.subscription
    : typeof p.subscription?.id === "string" ? (p.subscription.id as string) : null;
  const due = typeof pay.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(pay.dueDate) ? pay.dueDate : null;
  return { id: p.id, event: p.event, subscriptionId: sub, dueDate: due };
}

function checkDigits(digits: number[], weights: number[]): number {
  const sum = digits.reduce((s, d, i) => s + d * weights[i], 0);
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

/** CPF ou CNPJ válido → só os dígitos; inválido → null. */
export function validDocument(doc: string): string | null {
  const s = (doc ?? "").replace(/\D/g, "");
  if (!/^(\d{11}|\d{14})$/.test(s) || /^(\d)\1+$/.test(s)) return null;
  const n = [...s].map(Number);
  if (s.length === 11) {
    const d1 = checkDigits(n.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
    const d2 = checkDigits(n.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return d1 === n[9] && d2 === n[10] ? s : null;
  }
  const d1 = checkDigits(n.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = checkDigits(n.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d1 === n[12] && d2 === n[13] ? s : null;
}

export const EXTRA_UNIT_CENTS = 4900;

/** Valor mensal em reais: Pro soma R$ 49 por unidade além da primeira. */
export function monthlyValue(plan: PlanId, priceCents: number, units: number): number {
  const extra = plan === "pro" ? Math.max(0, units - 1) * EXTRA_UNIT_CENTS : 0;
  return (priceCents + extra) / 100;
}

type SubRow = { status?: string | null; trial_ends_at?: string | null; paid_until?: string | null } | null | undefined;
const future = (iso: string | null | undefined, now: Date) => !!iso && new Date(iso) > now;

/**
 * Ao assinar (ou assinar de novo). Quem cancelou volta a ter assinatura já aqui, antes do pagamento:
 * se continuasse "canceled", um segundo clique criaria outra assinatura no Asaas (cobrança dupla).
 * O acesso continua dependendo de trial_ends_at/paid_until (subscription_state no banco).
 */
export function statusOnSubscribe(sub: SubRow, now = new Date()): "trialing" | "active" {
  if (sub?.status !== "canceled") return sub?.status === "active" ? "active" : "trialing";
  return !sub.paid_until && future(sub.trial_ends_at, now) ? "trialing" : "active";
}

/** Primeira cobrança: no fim do teste ou do período já pago; senão, hoje. (AAAA-MM-DD) */
export function firstDueDate(sub: SubRow, now = new Date()): string {
  const iso = future(sub?.paid_until, now) ? sub!.paid_until! : !sub?.paid_until && future(sub?.trial_ends_at, now) ? sub!.trial_ends_at! : null;
  return (iso ? new Date(iso) : now).toISOString().slice(0, 10);
}

/** Link da fatura em aberto (a mais antiga); null = nada a pagar. */
export function openInvoice(payments: { status?: string; dueDate?: string; invoiceUrl?: string }[]): string | null {
  return payments.filter((p) => (p.status === "PENDING" || p.status === "OVERDUE") && p.invoiceUrl)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""))[0]?.invoiceUrl ?? null;
}
