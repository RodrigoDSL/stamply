/** Painel do cliente ("Meus selos"). Puro, testado com node --test. */

type Rw = { id: string; name: string; stamps_cost: number; stock: number | null };
type Card = {
  restaurant: { id: string; name: string; slug: string; brand_color: string };
  rewards: Rw[];
  balance: { balance: number; last_visit_at: string | null } | null;
};
type Move = { kind: string; delta: number; created_at: string; restaurant_id?: string };

const DAY = 86_400_000;

/** Resumo dos últimos 30 dias: visitas (1 por loja por dia), selos ganhos (inclui bônus) e prêmios usados. */
export function monthSummary(moves: Move[], now = new Date()) {
  const from = now.getTime() - 30 * DAY;
  const recent = moves.filter((m) => new Date(m.created_at).getTime() >= from);
  return {
    visits: new Set(recent.filter((m) => m.kind === "earn").map((m) => `${m.restaurant_id ?? ""} ${new Date(m.created_at).toDateString()}`)).size,
    stamps: recent.filter((m) => m.delta > 0 && m.kind !== "adjust").reduce((a, m) => a + m.delta, 0),
    redeemed: recent.filter((m) => m.kind === "redeem").length
  };
}

/** Prêmios já liberados: o mais caro que o saldo paga em cada loja primeiro (o mais valioso). */
export function readyRewards<C extends Card>(cards: C[]) {
  const out: { card: C; reward: C["rewards"][number] }[] = [];
  for (const c of cards) {
    if (!c.balance) continue;
    const bal = c.balance.balance;
    const ok = c.rewards.filter((r) => r.stamps_cost <= bal && (r.stock === null || r.stock > 0))
      .sort((a, b) => b.stamps_cost - a.stamps_cost);
    for (const reward of ok) out.push({ card: c, reward });
  }
  return out;
}

/** Cartões a até `max` selos do próximo prêmio, do mais perto para o mais longe. */
export function almostThere<C extends Card>(cards: C[], max = 2) {
  const out: { card: C; reward: C["rewards"][number]; missing: number; pct: number }[] = [];
  for (const c of cards) {
    if (!c.balance) continue;
    const bal = c.balance.balance;
    const next = c.rewards.filter((r) => r.stamps_cost > bal).sort((a, b) => a.stamps_cost - b.stamps_cost)[0];
    if (!next) continue;
    const missing = next.stamps_cost - bal;
    if (missing <= max) out.push({ card: c, reward: next, missing, pct: Math.round((bal / next.stamps_cost) * 100) });
  }
  return out.sort((a, b) => a.missing - b.missing || b.pct - a.pct);
}

/** Selos parados: saldo positivo e sem visita há `days` dias ou mais. */
export function dormant<C extends Card>(cards: C[], now = new Date(), days = 30) {
  return cards
    .filter((c) => (c.balance?.balance ?? 0) > 0 && c.balance?.last_visit_at
      && now.getTime() - new Date(c.balance.last_visit_at).getTime() >= days * DAY)
    .map((c) => ({ card: c, days: Math.floor((now.getTime() - new Date(c.balance!.last_visit_at!).getTime()) / DAY) }))
    .sort((a, b) => b.days - a.days);
}

export type CardSort = "recent" | "ready" | "most";
export const CARD_SORTS: { value: CardSort; label: string }[] = [
  { value: "recent", label: "Recentes" },
  { value: "ready", label: "Com prêmio" },
  { value: "most", label: "Mais selos" }
];

/** Ordena (e, em "Com prêmio", filtra) os cartões da lista completa. */
export function sortCards<C extends Card>(cards: C[], mode: CardSort): C[] {
  const bal = (c: C) => c.balance?.balance ?? 0;
  const last = (c: C) => c.balance?.last_visit_at ?? "";
  const has = (c: C) => c.rewards.some((r) => r.stamps_cost <= bal(c) && (r.stock === null || r.stock > 0));
  const list = mode === "ready" ? cards.filter(has) : [...cards];
  return list.sort((a, b) => (mode === "most" ? bal(b) - bal(a) : 0) || last(b).localeCompare(last(a)));
}

/** Saudação pela hora local. */
export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
