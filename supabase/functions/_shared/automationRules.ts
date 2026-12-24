/** Regras puras da rodada diária (testadas com node --test). Só sintaxe TypeScript apagável. */

export type AutomationItem = {
  kind: "birthday" | "reactivation" | "reminder";
  customer_id: string;
  restaurant_id: string;
  title: string;
  body: string;
  url: string;
  opt_in: boolean;
  email: boolean;
};

/** Push e e-mail são marketing: só para quem aceitou. O aviso no app já foi gravado pelo banco. */
export function plan(items: readonly AutomationItem[]) {
  const ok = items.filter((i) => i.opt_in === true);
  return {
    push: ok,
    email: ok.filter((i) => i.email === true)
  };
}

/** Compara o segredo do cron em tempo constante (evita adivinhar pelo tempo de resposta). */
export function sameSecret(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}
