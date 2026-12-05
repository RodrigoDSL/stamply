/**
 * Programa de selos é da MARCA (Fase A, C3): unidades da mesma marca compartilham programa,
 * recompensas e saldo. Uma unidade pode não ter programa próprio.
 * Só sintaxe TypeScript apagável.
 */
export type BrandProgram = { id: string; brand_id: string; is_default: boolean };

/** Programa padrão da marca da loja, ou null. */
export function programForRestaurant<P extends BrandProgram>(programs: readonly P[], restaurant: { brand_id: string }): P | null {
  return programs.find((p) => p.is_default && p.brand_id === restaurant.brand_id) ?? null;
}
