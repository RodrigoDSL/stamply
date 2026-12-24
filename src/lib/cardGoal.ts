/**
 * Cartela de selos: UMA regra para o app, a carteira do celular e o painel.
 * - goal = "Selos na cartela" configurado em Recompensas (ou 10). Nunca muda com o prêmio.
 * - next/missing = próximo prêmio ainda não alcançado, para o texto "Faltam X selos".
 * A carteira usa a mesma conta em supabase/functions/_shared/walletRules.ts (walletGoal, stampsText).
 * Puro, testado com node --test.
 */
type Rw = { name: string; stamps_cost: number };

export const cardSize = (programSize?: number | null) => (programSize && programSize > 0 ? programSize : 10);

export function cardGoal<R extends Rw>(rewards: R[], balance: number, programSize?: number | null) {
  const sorted = [...rewards].sort((a, b) => a.stamps_cost - b.stamps_cost);
  const next = sorted.find((r) => r.stamps_cost > balance) ?? null;
  return { goal: cardSize(programSize), next, missing: next ? next.stamps_cost - balance : 0, allUnlocked: !next && sorted.length > 0 };
}

/** "3 de 10 selos"; com mais selos que espaços na cartela, só o saldo. */
export const stampsText = (balance: number, goal: number) =>
  balance > goal ? `${balance} selos` : `${balance} de ${goal} selos`;

/** Prêmios que custam mais do que cabe na cartela (aviso em Recompensas). */
export const overCard = <R extends Rw>(rewards: R[], programSize?: number | null) =>
  rewards.filter((r) => r.stamps_cost > cardSize(programSize));
