/**
 * Meta do cartão de selos: UMA fonte para "N / meta", o tamanho da grade e o "Faltam X selos".
 * - Próxima recompensa ainda não alcançada (a mais barata acima do saldo).
 * - Tudo liberado: a recompensa mais cara (grade cheia).
 * - Sem recompensas: tamanho da cartela do programa (ou 10).
 * Puro, testado com node --test.
 */
type Rw = { name: string; stamps_cost: number };

export function cardGoal<R extends Rw>(rewards: R[], balance: number, programSize?: number | null) {
  const sorted = [...rewards].sort((a, b) => a.stamps_cost - b.stamps_cost);
  const next = sorted.find((r) => r.stamps_cost > balance) ?? null;
  const top = sorted[sorted.length - 1] ?? null;
  const goal = next?.stamps_cost ?? top?.stamps_cost ?? (programSize && programSize > 0 ? programSize : 10);
  return { goal, next, missing: next ? next.stamps_cost - balance : 0, allUnlocked: !next && !!top };
}

/**
 * Mesma regra de cardGoal para a tela de "selo recebido", que só tem a resposta do servidor
 * (saldo, quanto falta para a próxima e as liberadas), sem a lista completa de recompensas.
 */
export function scanGoal(r: { balance: number; stamps_required: number; next_reward: { missing: number } | null; unlocked_rewards: { stamps_cost: number }[] }) {
  if (r.next_reward) return r.balance + r.next_reward.missing;
  const top = Math.max(0, ...r.unlocked_rewards.map((x) => x.stamps_cost));
  if (top > 0) return top;
  return r.stamps_required > 0 ? r.stamps_required : 10;
}
