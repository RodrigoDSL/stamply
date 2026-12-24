/** Texto de cada movimento de selos, igual em todas as telas. Puro, testado com node --test. */
type Move = { kind: string; delta: number };

const BONUS: Record<string, { label: string; tail: string }> = {
  birthday: { label: "Presente de aniversário", tail: "de aniversário" },
  referral: { label: "Bônus de indicação", tail: "por indicação" },
  tier: { label: "Bônus do nível", tail: "de bônus do nível" },
  challenge: { label: "Desafio completo", tail: "por completar um desafio" }
};

const stamps = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? "selo" : "selos"}`;

/** Selo dado ao cliente (compra ou bônus). Vencimento, ajuste e resgate não são. */
export const isGain = (m: Move) => m.delta > 0 && m.kind !== "adjust" && m.kind !== "redeem";

export function movementLabel(m: Move): string {
  if (m.kind === "redeem") return "Resgate";
  if (m.kind === "adjust") return m.delta < 0 ? "Selos vencidos" : "Ajuste de selos";
  return BONUS[m.kind]?.label ?? "Selos ganhos";
}

/** Frase para a atividade: "ganhou 2 selos de aniversário". */
export function movementText(m: Move): string {
  if (m.kind === "redeem") return `usou ${stamps(m.delta)} em um resgate`;
  if (m.kind === "adjust") return m.delta < 0 ? `teve ${stamps(m.delta)} vencido${m.delta === -1 ? "" : "s"}` : `recebeu um ajuste de ${stamps(m.delta)}`;
  const b = BONUS[m.kind];
  return `ganhou ${stamps(m.delta)}${b ? ` ${b.tail}` : ""}`;
}
