/** Quantas visitas a mais no mês pagam a mensalidade. Puro. null = falta dado para a conta. */
export function visitsToPay(priceCents: number, ticket: number, marginPct: number): number | null {
  const perVisitCents = ticket * marginPct; // reais × % = centavos
  if (!(priceCents > 0) || !(perVisitCents > 0)) return null;
  return Math.ceil(priceCents / perVisitCents);
}
