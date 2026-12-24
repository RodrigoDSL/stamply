/**
 * "12,90", "12.90", "1.500" ou "R$ 1.234,50" → número. null se vazio, inválido ou acima de R$ 100 mil.
 * Ponto seguido de 3 dígitos é separador de milhar (como se escreve no Brasil).
 */
export function parseMoney(v: string): number | null {
  let t = v.replace(/[R$\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100000 ? n : null;
}
