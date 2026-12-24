/** "Ver como cliente": a loja vista por três clientes de exemplo. Função pura. */
export type PreviewStage = "new" | "almost" | "ready";

export const PREVIEW_STAGES: { value: PreviewStage; label: string }[] = [
  { value: "new", label: "Cliente novo" },
  { value: "almost", label: "Falta 1 selo" },
  { value: "ready", label: "Com prêmio" }
];

/** Selos do cliente de exemplo, a partir do prêmio mais barato da loja. */
export function previewBalance(stage: PreviewStage, rewards: readonly { stamps_cost: number }[]): number {
  if (stage === "new" || !rewards.length) return 0;
  const first = Math.min(...rewards.map((r) => r.stamps_cost));
  return stage === "ready" ? first : Math.max(0, first - 1);
}
