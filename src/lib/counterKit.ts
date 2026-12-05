/** Kit de balcão: dados do cartaz. Funções puras. */

export function kitReward(rewards: readonly { name: string; stamps_cost: number; is_active: boolean }[]): { name: string; stamps: number } | null {
  const best = rewards.filter((r) => r.is_active).sort((a, b) => a.stamps_cost - b.stamps_cost)[0];
  return best ? { name: best.name, stamps: best.stamps_cost } : null;
}

export function storeLink(appUrl: string, slug: string): string {
  return `${appUrl.replace(/\/+$/, "")}/app/loja/${encodeURIComponent(slug)}`;
}
