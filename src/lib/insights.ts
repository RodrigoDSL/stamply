/** Textos e regras de exibição de risco, fraude, NPS e integrações. Funções puras. */

// ---------- Clientes em risco ----------
export type RfmSegment = "campeao" | "ativo" | "novo" | "em_risco" | "perdido";
export type RfmRow = {
  customer_id: string; full_name: string; visits: number; recency_days: number;
  avg_gap_days: number | null; spend: number; balance: number; risk_score: number; segment: RfmSegment;
};
export type RiskPanel = { summary: Partial<Record<RfmSegment, number>>; value_at_risk: number; customers: RfmRow[] };

export const RFM: Record<RfmSegment, { label: string; hint: string; tone: "ok" | "brand" | "neutral" | "warn" | "error" }> = {
  campeao: { label: "Campeões", hint: "4+ visitas e no ritmo de sempre", tone: "ok" },
  ativo: { label: "Ativos", hint: "Voltando no ritmo de sempre", tone: "neutral" },
  novo: { label: "Novos", hint: "Uma visita, há menos de 30 dias", tone: "brand" },
  em_risco: { label: "Em risco", hint: "Sumiram há mais que o dobro do intervalo de sempre", tone: "warn" },
  perdido: { label: "Perdidos", hint: "Sem visita há mais de 120 dias", tone: "error" }
};
export const RFM_ORDER: RfmSegment[] = ["campeao", "ativo", "novo", "em_risco", "perdido"];

/** "vinha a cada 7 dias" / "veio uma vez". */
export function rhythm(r: Pick<RfmRow, "visits" | "avg_gap_days">): string {
  if (r.visits <= 1 || r.avg_gap_days === null) return "veio uma vez";
  const d = Math.max(1, Math.round(r.avg_gap_days));
  return d === 1 ? "vinha todo dia" : `vinha a cada ${d} dias`;
}

/** Quantos dias além do esperado (o dobro do ritmo, mínimo 14; 30 para quem veio 1 vez). */
export function daysLate(r: Pick<RfmRow, "visits" | "avg_gap_days" | "recency_days">): number {
  const limit = r.visits <= 1 || r.avg_gap_days === null ? 30 : Math.max(14, 2 * r.avg_gap_days);
  return Math.max(0, Math.round(r.recency_days - limit));
}

// ---------- Anti-fraude ----------
export type FraudKind = "staff_volume" | "customer_burst" | "self_stamp" | "staff_favorite" | "off_hours";
export type FraudAlert = {
  id: string; kind: FraudKind; day: string; severity: "low" | "medium" | "high";
  detail: Record<string, number>; created_at: string; resolved_at: string | null; resolution: "ok" | "fraud" | null;
  staff: string | null; customer: string | null;
};

const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

/** Título e explicação em linguagem do dono. */
export function describeFraud(a: Pick<FraudAlert, "kind" | "detail" | "staff" | "customer">): { title: string; text: string } {
  const who = a.staff ?? "Um funcionário";
  const cli = a.customer ?? "Um cliente";
  const d = a.detail ?? {};
  switch (a.kind) {
    case "staff_volume":
      return { title: "Volume fora do normal", text: `${who} entregou ${n(d.stamps)} selos no dia; a média é ${n(d.avg_14d)} por dia.` };
    case "customer_burst":
      return { title: "Muitos selos para um cliente", text: `${cli} recebeu selo ${n(d.times)} vezes no mesmo dia (${n(d.stamps)} selos).` };
    case "self_stamp":
      return { title: "Selo para si mesmo", text: `${who} gerou e usou o próprio QR ${n(d.times)} ${n(d.times) === 1 ? "vez" : "vezes"}.` };
    case "staff_favorite":
      return { title: "Sempre o mesmo cliente", text: `${who} deu selo para ${cli} ${n(d.times_7d)} vezes em 7 dias.` };
    case "off_hours":
      return { title: "Selos de madrugada", text: `${n(d.times)} selos entregues entre 0h e 5h.` };
  }
}

export const SEVERITY: Record<FraudAlert["severity"], { label: string; tone: "neutral" | "warn" | "error" }> = {
  low: { label: "Baixo", tone: "neutral" },
  medium: { label: "Médio", tone: "warn" },
  high: { label: "Alto", tone: "error" }
};

// ---------- NPS ----------
export type NpsBand = "promoter" | "passive" | "detractor";
export const npsBand = (score: number): NpsBand => (score >= 9 ? "promoter" : score >= 7 ? "passive" : "detractor");

/** Faixa do NPS para colorir o número (referência comum de mercado). */
export function npsLevel(nps: number | null): { label: string; tone: "neutral" | "error" | "warn" | "ok" | "brand" } {
  if (nps === null) return { label: "Sem respostas", tone: "neutral" };
  if (nps < 0) return { label: "Crítico", tone: "error" };
  if (nps < 50) return { label: "Bom, dá para melhorar", tone: "warn" };
  if (nps < 75) return { label: "Muito bom", tone: "ok" };
  return { label: "Excelente", tone: "brand" };
}

/** Pergunta de acompanhamento conforme a nota escolhida. */
export function npsFollowUp(score: number | null): string {
  if (score === null) return "";
  const b = npsBand(score);
  return b === "promoter" ? "Que bom! O que você mais gostou?" : b === "passive" ? "O que faltou para ser 10?" : "Poxa. O que deu errado?";
}

/** Link de WhatsApp para o dono responder um detrator (só com telefone de quem aceitou contato). */
export function whatsappLink(phone: string | null, text: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length <= 11 ? "55" + digits : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

// ---------- Integrações ----------
export const WEBHOOK_EVENTS: Record<string, string> = {
  "stamp.earned": "Selo entregue",
  "reward.redeemed": "Prêmio resgatado",
  "nps.received": "Nota NPS recebida"
};

export function isValidWebhookUrl(url: string): boolean {
  let u: URL;
  try { u = new URL(url.trim()); } catch { return false; }
  if (u.protocol !== "https:") return false;
  return !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[)/i.test(u.hostname);
}

/** Exemplo de chamada mostrado ao dono, com a URL do projeto. */
export function curlExample(functionsUrl: string, key = "SUA_CHAVE"): string {
  return [
    `curl -X POST ${functionsUrl}/partner-api/v1/sale-qr \\`,
    `  -H "Authorization: Bearer ${key}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"stamps": 1, "amount": 35.90, "note": "Pedido 123"}'`
  ].join("\n");
}
