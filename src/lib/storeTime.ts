/** Dias e horas no fuso da LOJA (nunca no do aparelho). Puro, testado com node --test. */

/** "AAAA-MM-DD" de um instante no fuso informado. */
export function dayIn(iso: string | Date, timeZone: string): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Diferença do fuso para UTC, em ms, naquele instante. */
function offset(t: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
  }).formatToParts(new Date(t));
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - t;
}

/** Instante em que o dia começa na loja. */
export function storeMidnight(day: string, timeZone: string): Date {
  const utc = Date.parse(`${day}T00:00:00Z`);
  const guess = utc - offset(utc, timeZone);
  return new Date(utc - offset(guess, timeZone));
}

/** Último segundo do dia na loja (23:59:59). */
export const storeDayEnd = (day: string, timeZone: string) => new Date(storeMidnight(addDays(day, 1), timeZone).getTime() - 1000);

/** Horas para o gráfico: das 6h às 23h, começando antes se houve visita de madrugada. */
export function hourWindow(byHour: number[]): { start: number; values: number[] } {
  const first = byHour.findIndex((v) => v > 0);
  const start = first < 0 ? 6 : Math.min(6, first);
  return { start, values: byHour.slice(start) };
}
