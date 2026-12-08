/**
 * Ordem dos blocos da loja: o que está mais perto de virar prêmio aparece primeiro.
 * Valor = quantos selos/visitas faltam (0 = prêmio já disponível); null = bloco não aparece.
 * Empate mantém a ordem padrão: cartão, promoções, desafios. Puro, testado com node --test.
 */
export type StoreSection = "card" | "promos" | "challenges";
const DEFAULT: StoreSection[] = ["card", "promos", "challenges"];

export function sectionOrder(missing: Partial<Record<StoreSection, number | null | undefined>>): StoreSection[] {
  const rank = (s: StoreSection) => missing[s] ?? Number.POSITIVE_INFINITY;
  return [...DEFAULT].sort((a, b) => rank(a) - rank(b) || DEFAULT.indexOf(a) - DEFAULT.indexOf(b));
}

/** Desafios: menor número de visitas que falta entre os não completos (completo não conta). */
export function challengesMissing(list: { visits_needed: number; progress: number; completed: boolean }[]): number | null {
  const open = list.filter((c) => !c.completed).map((c) => Math.max(0, c.visits_needed - c.progress));
  return open.length ? Math.min(...open) : null;
}

/** Promoções: vale disponível = 0; senão o menor número de selos que falta nas cartelas. */
export function promosMissing(goals: { goal: number; balance: number }[], vouchers: number): number | null {
  if (vouchers > 0) return 0;
  if (!goals.length) return null;
  return Math.min(...goals.map((g) => Math.max(0, g.goal - g.balance)));
}
