/**
 * Relatório do restaurante (Fase C2): agrega as linhas do período no navegador.
 * Função pura, testada com node --test. Só sintaxe TypeScript apagável.
 * Os dias são contados no fuso da loja, não no do aparelho.
 */
import { isGain } from "./movement.ts";
import { dayIn } from "./storeTime.ts";

export type ReportInput = {
  movements: { customer_id: string; kind: string; delta: number; created_at: string }[];
  sales: { amount: number | string | null; stamps: number; used_at: string | null }[];
  redemptions: { reward_name: string; stamps_cost: number; status: string; confirmed_at: string | null }[];
  campaigns: { title: string; channel: string; sent_at: string | null; recipients_count: number; email_sent?: number | null; email_failed?: number | null }[];
  /** primeira visita de cada cliente na loja (stamp_balances.first_visit_at) */
  firstVisits: { customer_id: string; first_visit_at: string | null }[];
  /** avaliações pós-visita do período (opcional) */
  reviews?: { rating: number; created_at: string }[];
};

export type DayRow = { day: string; stamps: number; visits: number; redemptions: number; sales: number; ratingSum: number; ratingCount: number };

export type Report = {
  from: string;
  to: string;
  totals: {
    stampsEarned: number;
    /** selos de aniversário, indicação, nível e desafio */
    bonusStamps: number;
    /** 1 visita por cliente por dia */
    visits: number;
    salesCount: number;
    salesAmount: number;
    activeCustomers: number;
    newCustomers: number;
    returningCustomers: number;
    redemptions: number;
    stampsRedeemed: number;
    campaignsSent: number;
    campaignRecipients: number;
    reviews: number;
    /** média das notas no período, com 1 casa (null sem avaliações) */
    avgRating: number | null;
  };
  days: DayRow[];
  topRewards: { name: string; count: number }[];
  campaigns: { title: string; channel: string; sent_at: string; recipients: number; email_sent: number; email_failed: number }[];
};

export { dayIn };

/** Lista de dias de `from` a `to` (inclusive), formato AAAA-MM-DD. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Período dos últimos `n` dias terminando em `today` (fuso da loja). */
export function lastDays(n: number, today: Date, timeZone: string): { from: string; to: string } {
  const to = dayIn(today, timeZone);
  const d = new Date(`${to}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (n - 1));
  return { from: d.toISOString().slice(0, 10), to };
}

const money = (v: number | string | null) => {
  const n = typeof v === "string" ? Number(v) : v ?? 0;
  return Number.isFinite(n) ? n : 0;
};

export function buildReport(input: ReportInput, from: string, to: string, timeZone: string): Report {
  const inRange = (iso: string | null) => {
    if (!iso) return false;
    const d = dayIn(iso, timeZone);
    return d >= from && d <= to;
  };
  const days = new Map<string, DayRow>(daysBetween(from, to).map((day) => [day, { day, stamps: 0, visits: 0, redemptions: 0, sales: 0, ratingSum: 0, ratingCount: 0 }]));

  let stampsEarned = 0, bonusStamps = 0, visits = 0;
  const active = new Set<string>();
  const seen = new Set<string>();
  for (const m of input.movements) {
    if (!inRange(m.created_at)) continue;
    const day = dayIn(m.created_at, timeZone);
    const row = days.get(day)!;
    if (m.kind === "earn") {
      stampsEarned += m.delta; row.stamps += m.delta;
      const visit = `${m.customer_id} ${day}`;
      if (!seen.has(visit)) { seen.add(visit); visits += 1; row.visits += 1; }
      active.add(m.customer_id);
    } else if (isGain(m)) {
      bonusStamps += m.delta; row.stamps += m.delta;
    }
  }

  let salesCount = 0, salesAmount = 0;
  for (const s of input.sales) {
    if (!inRange(s.used_at)) continue;
    salesCount += 1;
    const v = money(s.amount);
    salesAmount += v;
    days.get(dayIn(s.used_at!, timeZone))!.sales += v;
  }

  let redemptions = 0, stampsRedeemed = 0;
  const rewards = new Map<string, number>();
  for (const r of input.redemptions) {
    if (r.status !== "confirmed" || !inRange(r.confirmed_at)) continue;
    redemptions += 1; stampsRedeemed += r.stamps_cost;
    days.get(dayIn(r.confirmed_at!, timeZone))!.redemptions += 1;
    rewards.set(r.reward_name, (rewards.get(r.reward_name) ?? 0) + 1);
  }

  let ratingSum = 0, reviews = 0;
  for (const v of input.reviews ?? []) {
    if (!inRange(v.created_at)) continue;
    const row = days.get(dayIn(v.created_at, timeZone))!;
    row.ratingSum += v.rating; row.ratingCount += 1;
    ratingSum += v.rating; reviews += 1;
  }

  const first = new Map(input.firstVisits.map((f) => [f.customer_id, f.first_visit_at]));
  let newCustomers = 0;
  for (const c of active) {
    const f = first.get(c);
    if (f && dayIn(f, timeZone) >= from) newCustomers += 1;
  }

  const campaigns = input.campaigns
    .filter((c) => inRange(c.sent_at))
    .sort((a, b) => (a.sent_at! < b.sent_at! ? 1 : -1))
    .map((c) => ({ title: c.title, channel: c.channel, sent_at: c.sent_at!, recipients: c.recipients_count, email_sent: c.email_sent ?? 0, email_failed: c.email_failed ?? 0 }));

  return {
    from, to,
    totals: {
      stampsEarned, bonusStamps, visits, salesCount,
      salesAmount: Math.round(salesAmount * 100) / 100,
      activeCustomers: active.size, newCustomers, returningCustomers: active.size - newCustomers,
      redemptions, stampsRedeemed,
      campaignsSent: campaigns.length,
      campaignRecipients: campaigns.reduce((a, c) => a + c.recipients, 0),
      reviews,
      avgRating: reviews ? Math.round((ratingSum / reviews) * 10) / 10 : null
    },
    days: [...days.values()],
    topRewards: [...rewards].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5),
    campaigns
  };
}

/** Linhas do CSV por dia (para o Excel brasileiro: vírgula decimal). */
export function dailyCsv(r: Report): { headers: string[]; rows: (string | number)[][] } {
  const brl = (n: number) => n.toFixed(2).replace(".", ",");
  return {
    headers: ["Dia", "Visitas", "Selos", "Resgates", "Vendas (R$)", "Avaliações", "Nota média"],
    rows: r.days.map((d) => [d.day.split("-").reverse().join("/"), d.visits, d.stamps, d.redemptions, brl(d.sales),
      d.ratingCount, d.ratingCount ? (d.ratingSum / d.ratingCount).toFixed(1).replace(".", ",") : ""])
  };
}
