/** Segmentação de clientes por frequência e painel de retorno. Funções puras. */

export type Segment = "novo" | "frequente" | "ocasional" | "em_risco" | "sumido";

export const SEGMENTS: Record<Segment, { label: string; hint: string; tone: "brand" | "ok" | "neutral" | "warn" | "error" }> = {
  frequente: { label: "Frequentes", hint: "4+ visitas e voltou nos últimos 30 dias", tone: "ok" },
  novo: { label: "Novos", hint: "Primeira visita nos últimos 30 dias", tone: "brand" },
  ocasional: { label: "Ocasionais", hint: "Voltaram nos últimos 30 dias, poucas visitas", tone: "neutral" },
  em_risco: { label: "Em risco", hint: "Sem visita há 30 a 59 dias", tone: "warn" },
  sumido: { label: "Sumiram", hint: "Sem visita há 60 dias ou mais", tone: "error" }
};

export const SEGMENT_ORDER: Segment[] = ["frequente", "novo", "ocasional", "em_risco", "sumido"];

type Row = { visits: number; first_visit_at: string | null; last_visit_at: string | null };

const DAY = 86_400_000;
export const daysSince = (iso: string | null, now: Date): number | null =>
  iso ? Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY)) : null;

export function segmentOf(c: Row, now: Date): Segment {
  const last = daysSince(c.last_visit_at ?? c.first_visit_at, now);
  if (last === null) return "sumido";
  if (last >= 60) return "sumido";
  if (last >= 30) return "em_risco";
  const first = daysSince(c.first_visit_at, now);
  if (c.visits >= 4) return "frequente";
  if (first !== null && first < 30) return "novo";
  return "ocasional";
}

export type ReturnPanel = {
  total: number;
  counts: Record<Segment, number>;
  /** clientes com 2+ visitas / total (%) */
  returnRate: number;
  /** clientes antigos (não novos) que voltaram nos últimos 30 dias */
  cameBack30: number;
};

export function returnPanel(rows: readonly Row[], now: Date): ReturnPanel {
  const counts: Record<Segment, number> = { novo: 0, frequente: 0, ocasional: 0, em_risco: 0, sumido: 0 };
  let returning = 0;
  let cameBack30 = 0;
  for (const c of rows) {
    const s = segmentOf(c, now);
    counts[s]++;
    if (c.visits >= 2) returning++;
    const first = daysSince(c.first_visit_at, now);
    const isNew = first !== null && first < 30;
    if ((s === "frequente" || s === "ocasional") && c.visits >= 2 && !isNew) cameBack30++;
  }
  return { total: rows.length, counts, returnRate: rows.length ? Math.round((returning / rows.length) * 100) : 0, cameBack30 };
}
