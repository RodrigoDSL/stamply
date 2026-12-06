/** Várias unidades (puro, testado com node --test). */
import { formatPrice } from "./billing.ts";

export type Unit = { id: string; name: string; slug: string; city: string | null; is_active: boolean; is_primary: boolean; is_current: boolean };
export type UnitSummary = { id: string; name: string; visits: number; stamps: number; redemptions: number; new_customers: number };

export const EXTRA_UNIT_CENTS = 4900;

const ERRORS: Record<string, string> = {
  not_owner: "Só o dono pode criar unidades.",
  invalid_name: "O nome precisa ter de 2 a 80 caracteres.",
  needs_pro: "Unidades extras fazem parte do plano Pro. Veja em Plano.",
  too_many: "Limite de 20 unidades."
};
export const unitError = (code: string) => ERRORS[code] ?? "Não foi possível criar a unidade.";

export function extraUnitsText(units: number): string | null {
  const n = units - 1;
  if (n < 1) return null;
  return `${n} ${n === 1 ? "unidade extra" : "unidades extras"}: + ${formatPrice(n * EXTRA_UNIT_CENTS)}/mês no plano Pro`;
}
