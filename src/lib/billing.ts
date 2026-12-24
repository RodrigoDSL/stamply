/** Regras da tela de plano e da faixa de aviso. Funções puras. */

export type SubState = "trialing" | "active" | "past_due" | "blocked";
export type Sub = {
  plan: "essencial" | "pro";
  plan_name: string;
  price_cents: number;
  state: SubState;
  trial_ends_at: string | null;
  paid_until: string | null;
  has_subscription: boolean;
  is_owner: boolean;
  units?: number;
};

const DAY = 86_400_000;
export const GRACE_DAYS = 7;

export function daysLeft(iso: string | null, now = new Date()): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY));
}

const plural = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

export function bannerFor(s: Sub, now = new Date()): { tone: "info" | "warn" | "error"; text: string } | null {
  if (s.state === "trialing") {
    const d = daysLeft(s.trial_ends_at, now);
    return d <= 3 ? { tone: "info", text: `Seu teste grátis termina em ${plural(d)}.` } : null;
  }
  if (s.state === "past_due") {
    const limit = s.paid_until ? new Date(new Date(s.paid_until).getTime() + GRACE_DAYS * DAY).toISOString() : null;
    return { tone: "warn", text: `Pagamento em atraso. Regularize em até ${plural(daysLeft(limit, now))} para não bloquear o painel.` };
  }
  if (s.state === "blocked" && s.has_subscription) {
    return { tone: "error", text: "Painel bloqueado: falta pagar a fatura. Assim que o pagamento for confirmado, tudo volta sozinho. Seus clientes continuam com os selos." };
  }
  if (s.state === "blocked") {
    return {
      tone: "error",
      text: "Painel bloqueado: escolha um plano para voltar a gerar QR e enviar campanhas. Seus clientes continuam com os selos."
    };
  }
  return null;
}

export function formatPrice(cents: number): string {
  return `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;
}

export const PLAN_FEATURES: Record<"essencial" | "pro", string[]> = {
  essencial: [
    "Selos, recompensas e QR de venda",
    "Cardápio e kit de balcão",
    "Relatórios e avaliações",
    "Avisos dentro do app",
    "Até 2 funcionários"
  ],
  pro: [
    "Tudo do Essencial",
    "Campanhas por push e e-mail",
    "Recomendações de campanha",
    "API e webhooks para PDV e ERP",
    "Funcionários sem limite"
  ]
};
