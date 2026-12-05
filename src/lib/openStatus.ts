/**
 * "Aberto agora" calculado no fuso da LOJA (nunca no do aparelho).
 *
 * Formato (restaurants.opening_schedule): um turno por dia da semana,
 * { sun|mon|…|sat: { open: "HH:MM", close: "HH:MM" } | null }.
 * - Dia ausente ou null = fechado nesse dia.
 * - close <= open = turno que passa da meia-noite (ex.: 18:00–02:00;
 *   close "00:00" = até a meia-noite). O fechamento é exclusivo.
 * - Horário inválido no dia = fechado (nunca mostra aberto por engano).
 *
 * Só usa sintaxe TypeScript apagável, para rodar com node --experimental-strip-types.
 */

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type DayHours = { open: string; close: string };
export type OpeningSchedule = Partial<Record<Weekday, DayHours | null>>;
export type OpenStatus = { open: boolean; label: string };

export const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "HH:MM" → minutos desde 00:00; null se inválido. */
function toMinutes(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}

/** Turno válido do dia em minutos, ou null. */
function shift(schedule: OpeningSchedule, day: Weekday): { open: number; close: number; closeLabel: string; openLabel: string } | null {
  const d = schedule[day];
  if (!d) return null;
  const open = toMinutes(d.open);
  const close = toMinutes(d.close);
  if (open === null || close === null || open === close) return null;
  return { open, close, openLabel: d.open.trim(), closeLabel: d.close.trim() };
}

/** Dia da semana e minutos do dia no fuso informado. */
function localTime(now: Date, timeZone: string): { day: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = get("weekday").slice(0, 3).toLowerCase() as Weekday;
  const minutes = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  return { day, minutes };
}

export function openStatus(schedule: OpeningSchedule | null, now: Date, timeZone: string): OpenStatus {
  if (!schedule) return { open: false, label: "Horário não informado" };

  const { day, minutes } = localTime(now, timeZone);
  const today = shift(schedule, day);
  const yesterday = shift(schedule, WEEKDAYS[(WEEKDAYS.indexOf(day) + 6) % 7]);

  // 1) ainda no turno de ontem que passou da meia-noite
  if (yesterday && yesterday.close < yesterday.open && minutes < yesterday.close) {
    return { open: true, label: `Aberto até ${yesterday.closeLabel}` };
  }

  if (!today) return { open: false, label: "Fechado hoje" };

  // 2) turno de hoje (normal ou que vai passar da meia-noite)
  const overnight = today.close < today.open;
  const inside = overnight ? minutes >= today.open : minutes >= today.open && minutes < today.close;
  if (inside) return { open: true, label: `Aberto até ${today.closeLabel}` };
  if (minutes < today.open) return { open: false, label: `Abre às ${today.openLabel}` };
  return { open: false, label: "Fechado agora" };
}
