// Conferência de números do texto da IA contra os dados reais da loja.
export type Checkable = {
  title: string;
  message: string;
  how_it_works: string;
  duration_days: number;
  expected_impact: string;
  kpis: string[];
  rationale: string;
};

/** Extrai números de um texto em pt-BR ("1.234", "12,5", "30%"). */
export const nums = (s: string): number[] =>
  (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((x) => {
    const t = /^\d{1,3}(\.\d{3})+$/.test(x) ? x.replace(/\./g, "") : x;
    return Number(t.replace(",", "."));
  });

const near = (allowed: number[], n: number) => allowed.some((a) => Math.abs(a - n) < 0.051 || Math.round(a) === n);

/**
 * Números que a IA citou e que não vêm dos dados.
 * Texto para o cliente (título, mensagem, mecânica) pode ter inteiros pequenos
 * de mecânica (0 a 24: "1 selo extra", "das 14h às 17h"). Análises
 * (impacto, justificativa, indicadores) só podem citar números dos dados.
 */
export function violations(s: Checkable, allowed: number[]): number[] {
  const bad = new Set<number>();
  const small = (n: number) => Number.isInteger(n) && n >= 0 && n <= 24;
  for (const f of [s.title, s.message, s.how_it_works])
    for (const n of nums(f)) if (!near([...allowed, s.duration_days], n) && !small(n)) bad.add(n);
  for (const f of [s.expected_impact, s.rationale, ...s.kpis])
    for (const n of nums(f)) if (!near([...allowed, s.duration_days, 30], n)) bad.add(n);
  return [...bad];
}

/** Remove de um texto analítico qualquer frase com número fora dos dados. */
export function stripUnverified(text: string, allowed: number[]): string {
  return text
    .split(/(?<=[.!?;])\s+/)
    .filter((sentence) => nums(sentence).every((n) => near(allowed, n)))
    .join(" ")
    .trim();
}
