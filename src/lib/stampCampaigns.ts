/** Cartelas de campanha (selo por compra específica). Puro, testado com node --test. */

export type StampCampaign = {
  id: string;
  restaurant_id: string;
  brand_id: string | null;
  name: string;
  rule_text: string;
  min_amount: number | null;
  weekdays: number[] | null;
  starts_at: string | null;
  ends_at: string | null;
  goal: number;
  reward_name: string;
  reward_description: string | null;
  voucher_days: number;
  max_per_customer: number | null;
  is_active: boolean;
};

export type CampaignVoucher = {
  id: string;
  campaign_id: string;
  restaurant_id: string;
  reward_name: string;
  status: "available" | "used";
  code: string | null;
  code_expires_at: string | null;
  expires_at: string;
  used_at: string | null;
};

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Dia da semana (0 = domingo) no fuso da loja. */
export function weekdayInTz(now: Date, tz: string): number {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(d);
}

/** Mesma regra do banco (campaign_check): devolve o código de erro ou null se vale agora. */
export function campaignProblem(c: Pick<StampCampaign, "is_active" | "starts_at" | "ends_at" | "weekdays" | "min_amount">,
  amount: number | null, now = new Date(), tz = "America/Sao_Paulo"): string | null {
  if (!c.is_active) return "campaign_invalid";
  if ((c.starts_at && now < new Date(c.starts_at)) || (c.ends_at && now >= new Date(c.ends_at))) return "campaign_not_today";
  if (c.weekdays && !c.weekdays.includes(weekdayInTz(now, tz))) return "campaign_not_today";
  if (c.min_amount != null && (amount == null || amount < c.min_amount)) return "campaign_min_amount";
  return null;
}

/** Validação do formulário do lojista (mesmos limites do banco). */
export function campaignFormProblem(f: { name: string; rule_text: string; goal: number; reward_name: string; voucher_days: number;
  min_amount: number | null; max_per_customer: number | null; weekdays: number[] | null; starts_at: string | null; ends_at: string | null }): string | null {
  if (f.name.trim().length < 2) return "Dê um nome à cartela.";
  if (f.rule_text.trim().length < 2) return "Escreva a regra que o cliente vai ler.";
  if (!Number.isInteger(f.goal) || f.goal < 2 || f.goal > 50) return "A meta vai de 2 a 50 selos.";
  if (f.reward_name.trim().length < 2) return "Diga qual é o prêmio.";
  if (!Number.isInteger(f.voucher_days) || f.voucher_days < 1 || f.voucher_days > 180) return "A validade do vale vai de 1 a 180 dias.";
  if (f.min_amount != null && !(f.min_amount > 0)) return "O valor mínimo precisa ser maior que zero.";
  if (f.max_per_customer != null && !(Number.isInteger(f.max_per_customer) && f.max_per_customer >= 1 && f.max_per_customer <= 100)) return "O limite por cliente vai de 1 a 100.";
  if (f.weekdays && f.weekdays.length === 0) return "Escolha pelo menos um dia da semana.";
  if (f.starts_at && f.ends_at && new Date(f.ends_at) <= new Date(f.starts_at)) return "O fim precisa ser depois do início.";
  return null;
}

/** Resumo das condições para mostrar (ex.: "Acima de R$ 50,00 · Seg, Sex · até 31/12"). */
export function campaignConditions(c: Pick<StampCampaign, "min_amount" | "weekdays" | "starts_at" | "ends_at">): string {
  const parts: string[] = [];
  if (c.min_amount != null) parts.push(`Acima de ${c.min_amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`);
  if (c.weekdays) parts.push(c.weekdays.length === 7 ? "Todos os dias" : [...c.weekdays].sort().map((d) => WEEKDAYS[d]).join(", "));
  const fmt = (s: string) => new Date(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  if (c.starts_at && c.ends_at) parts.push(`${fmt(c.starts_at)} a ${fmt(c.ends_at)}`);
  else if (c.ends_at) parts.push(`até ${fmt(c.ends_at)}`);
  else if (c.starts_at) parts.push(`a partir de ${fmt(c.starts_at)}`);
  return parts.join(" · ");
}
