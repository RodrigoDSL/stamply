/** Conta da página inicial: quantos prêmios as visitas rendem em um ano. Puro, testado com node --test. */
export const CARD_SIZE = 10;

export function prizesPerYear(visitsPerMonth: number, prizeValue: number) {
  const visits = Math.max(0, Math.round(visitsPerMonth)) * 12;
  const prizes = Math.floor(visits / CARD_SIZE);
  return { visits, prizes, value: prizes * Math.max(0, prizeValue) };
}
