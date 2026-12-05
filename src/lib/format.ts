import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";
import { ptBR } from "date-fns/locale";
import { clsx, type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);

export const brl = (v: number | null | undefined) =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const num = (v: number | null | undefined) => (v ?? 0).toLocaleString("pt-BR");

export const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Converte para Date; devolve null se for nulo, vazio ou inválido. */
export function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** format() que nunca quebra: data inválida ou nula vira "—". */
export function safeFormat(v: string | number | Date | null | undefined, pattern: string) {
  const d = toDate(v);
  return d ? format(d, pattern, { locale: ptBR }) : "—";
}

/** Data de um dia ("2026-11-06" ou "2026-11-06T00:00:00") ao meio-dia local, sem pular de dia por fuso. */
export function dayLabel(v: string | null | undefined, pattern = "dd/MM") {
  const day = v ? String(v).slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? safeFormat(`${day}T12:00:00`, pattern) : "—";
}

export function when(iso: string | null | undefined) {
  const d = toDate(iso);
  if (!d) return "—";
  if (isToday(d)) return `Hoje, ${format(d, "HH:mm")}`;
  if (isYesterday(d)) return `Ontem, ${format(d, "HH:mm")}`;
  return format(d, "dd MMM yyyy, HH:mm", { locale: ptBR });
}

export const shortDate = (iso: string | null | undefined) => safeFormat(iso, "dd/MM/yyyy");

export const ago = (iso: string | null | undefined) => {
  const d = toDate(iso);
  return d ? formatDistanceToNowStrict(d, { locale: ptBR, addSuffix: true }) : "—";
};

export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "S";

/** Variação percentual entre dois períodos; null quando não há base. */
export const change = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null);

/** "Falta 1 selo" / "Faltam 3 selos". */
export const faltam = (n: number, one = "selo", many = "selos") => (n === 1 ? `Falta 1 ${one}` : `Faltam ${num(n)} ${many}`);
