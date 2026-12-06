/** Níveis de cliente (puro, testado com node --test). */

export type Tier = "bronze" | "silver" | "gold";
export const TIER_LABEL: Record<Tier, string> = { bronze: "Bronze", silver: "Prata", gold: "Ouro" };

export type TierSettings = {
  tiers_enabled: boolean;
  tier_silver_visits: number;
  tier_gold_visits: number;
  tier_silver_bonus: number;
  tier_gold_bonus: number;
};

export type MyTier = { restaurant_id: string; enabled: boolean; tier: Tier; visits: number; next_tier: Tier | null; missing: number };

/** Mesmos limites do banco; devolve a mensagem de erro ou null. */
export function tierProblem(s: TierSettings): string | null {
  const { tier_silver_visits: sv, tier_gold_visits: gv } = s;
  if (!Number.isInteger(sv) || sv < 1 || !Number.isInteger(gv) || sv >= gv) return "Prata precisa de pelo menos 1 visita e menos visitas que Ouro.";
  if (gv > 200) return "Ouro vai até 200 visitas.";
  for (const b of [s.tier_silver_bonus, s.tier_gold_bonus]) {
    if (!Number.isInteger(b) || b < 0 || b > 5) return "O bônus de nível vai de 0 a 5 selos.";
  }
  return null;
}

export function progressText(t: Pick<MyTier, "tier" | "next_tier" | "missing">): string {
  if (!t.next_tier) return "Você está no nível máximo";
  return `${t.missing === 1 ? "Falta 1 visita" : `Faltam ${t.missing} visitas`} para ${TIER_LABEL[t.next_tier]}`;
}
