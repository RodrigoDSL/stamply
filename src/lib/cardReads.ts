/** Leituras do cartão na tela Segurança. Funções puras. */
export type CardRead = {
  id: string; created_at: string; action: "read" | "stamp" | "redeem"; source: "camera" | "typed";
  result: string; stamps: number | null; customer: string | null; staff: string | null;
};
type Tone = "ok" | "warn" | "error" | "neutral";

const RESULT: Record<string, { label: string; tone: Tone }> = {
  card_daily_limit: { label: "Limite do dia", tone: "warn" },
  customer_daily_limit: { label: "Limite do prêmio", tone: "warn" },
  daily_limit: { label: "Limite do prêmio", tone: "warn" },
  card_replaced: { label: "Código trocado", tone: "error" },
  other_store: { label: "Outra loja", tone: "error" },
  card_not_found: { label: "Não existe", tone: "error" },
  code_not_found: { label: "Não existe", tone: "error" },
  not_found: { label: "Não existe", tone: "error" },
  already_used: { label: "Já usado", tone: "warn" },
  expired: { label: "Expirado", tone: "warn" },
  insufficient_stamps: { label: "Sem saldo", tone: "warn" }
};

export function describeRead(r: Pick<CardRead, "action" | "source" | "result" | "stamps">): { text: string; label: string; tone: Tone } {
  const n = r.stamps ?? 0;
  const stamps = `${n} ${n === 1 ? "selo" : "selos"}`;
  const text = r.action === "stamp" ? `Dar ${stamps}` : r.action === "redeem" ? `Resgate de ${stamps}` : r.source === "typed" ? "Código digitado" : "QR lido";
  if (r.result === "ok") return { text, label: r.action === "read" ? "Lido" : "Feito", tone: r.action === "read" ? "neutral" : "ok" };
  return { text, ...(RESULT[r.result] ?? { label: "Recusado", tone: "warn" as Tone }) };
}
