/** Situação de uma recompensa para o cliente (linha da loja e painel de detalhes). Puro, testado com node --test. */
type Rw = { stamps_cost: number; stock: number | null };
type Lim = { left_today: number | null; my_left_today: number | null } | null | undefined;

export type RewardBlock = "missing" | "out_of_stock" | "daily_limit" | "customer_daily_limit" | null;

export function rewardStatus(rw: Rw, balance: number, lim?: Lim) {
  const missing = Math.max(0, rw.stamps_cost - balance);
  const block: RewardBlock =
    rw.stock !== null && rw.stock <= 0 ? "out_of_stock"
    : missing > 0 ? "missing"
    : lim?.my_left_today === 0 ? "customer_daily_limit"
    : lim?.left_today === 0 ? "daily_limit"
    : null;
  return { ok: block === null, block, missing, pct: rw.stamps_cost > 0 ? Math.min(100, Math.round((balance / rw.stamps_cost) * 100)) : 100 };
}

export function blockText(block: RewardBlock, missing: number): string | null {
  switch (block) {
    case "out_of_stock": return "Esgotada";
    case "missing": return missing === 1 ? "Falta 1 selo" : `Faltam ${missing} selos`;
    case "customer_daily_limit": return "Você já resgatou hoje. Volte amanhã";
    case "daily_limit": return "Acabou por hoje. Volte amanhã";
    default: return null;
  }
}
