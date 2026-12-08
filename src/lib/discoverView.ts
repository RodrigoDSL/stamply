/** Tela Descobrir: busca, "Seus prêmios" e linhas de recompensa por loja. Puro, testado com node --test. */

type Rw = { id: string; name: string; stamps_cost: number; stock: number | null; image_url?: string | null };
type Store = { restaurant: { id: string; name: string }; rewards: Rw[]; balance: { balance: number } | null };

export type RewardStatus = "ready" | "missing" | "out_of_stock";
export type RewardRow<R extends Rw> = { reward: R; status: RewardStatus; missing: number; highlight: boolean };

export const normalizeText = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** A loja aparece se o nome bate ou se alguma recompensa bate (estas vêm em rewardIds para destaque). */
export function matchStore(s: Store, term: string): { match: boolean; rewardIds: string[] } {
  const t = normalizeText(term);
  if (!t) return { match: true, rewardIds: [] };
  const rewardIds = s.rewards.filter((r) => normalizeText(r.name).includes(t)).map((r) => r.id);
  return { match: normalizeText(s.restaurant.name).includes(t) || rewardIds.length > 0, rewardIds };
}

function row<R extends Rw>(r: R, bal: number, highlight = false): RewardRow<R> {
  if (r.stock !== null && r.stock <= 0) return { reward: r, status: "out_of_stock", missing: 0, highlight };
  const missing = Math.max(0, r.stamps_cost - bal);
  return { reward: r, status: missing === 0 ? "ready" : "missing", missing, highlight };
}
const rank = (x: RewardRow<Rw>) => (x.status === "ready" ? 0 : x.status === "missing" ? 1 : 2);

/** "Seus prêmios": só lojas onde o cliente tem selos. Pode resgatar → falta menos → esgotadas. */
export function myPrizes<S extends Store>(stores: S[]) {
  return stores
    .filter((s) => s.balance)
    .flatMap((s) => s.rewards.map((r) => ({ store: s, ...row(r as S["rewards"][number], s.balance!.balance) })))
    .sort((a, b) => rank(a) - rank(b) || a.missing - b.missing || a.reward.stamps_cost - b.reward.stamps_cost);
}

/** Recompensas no bloco da loja: as achadas pela busca primeiro, depois por custo; até `max`. */
export function storeRewardRows<S extends Store>(s: S, highlightIds: string[], max = 3) {
  const bal = s.balance?.balance ?? 0;
  const all = s.rewards
    .map((r) => row(r as S["rewards"][number], bal, highlightIds.includes(r.id)))
    .sort((a, b) => Number(b.highlight) - Number(a.highlight) || a.reward.stamps_cost - b.reward.stamps_cost);
  return { rows: all.slice(0, max), more: Math.max(0, all.length - max) };
}
