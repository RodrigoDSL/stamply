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

/** Semana na ordem de exibição (começa na segunda) e nomes curtos/longos em português. */
export const WEEK_DISPLAY: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_SHORT: Record<Weekday, string> = { sun: "dom", mon: "seg", tue: "ter", wed: "qua", thu: "qui", fri: "sex", sat: "sáb" };
export const DAY_LONG: Record<Weekday, string> = {
  sun: "Domingo", mon: "Segunda", tue: "Terça", wed: "Quarta", thu: "Quinta", fri: "Sexta", sat: "Sábado"
};

/** Texto do turno de um dia: "08:00–18:00" ou "fechado" (horário inválido conta como fechado). */
export function dayHoursText(schedule: OpeningSchedule, day: Weekday): string {
  const s = shift(schedule, day);
  return s ? `${s.openLabel}–${s.closeLabel}` : "fechado";
}

/**
 * Resumo para o campo de texto livre (opening_hours), agrupando dias seguidos:
 * "Seg a sex, 08:00–18:00 · Sáb, 09:00–13:00 · Dom, fechado".
 */
export function scheduleLabel(schedule: OpeningSchedule | null): string {
  if (!schedule) return "";
  const texts = WEEK_DISPLAY.map((d) => dayHoursText(schedule, d));
  if (texts.every((t) => t === "fechado")) return "Fechado";
  if (texts.every((t) => t === texts[0])) return `Todos os dias, ${texts[0]}`;

  const groups: { from: number; to: number; text: string }[] = [];
  texts.forEach((text, i) => {
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.to = i;
    else groups.push({ from: i, to: i, text });
  });

  const out = groups.map((g) => {
    const a = DAY_SHORT[WEEK_DISPLAY[g.from]];
    const b = DAY_SHORT[WEEK_DISPLAY[g.to]];
    const days = g.from === g.to ? a : g.to === g.from + 1 ? `${a} e ${b}` : `${a} a ${b}`;
    return `${days.charAt(0).toUpperCase()}${days.slice(1)}, ${g.text}`;
  });
  return out.join(" · ");
}

/** Dia da semana agora no fuso da loja (para destacar "hoje" na lista da semana). */
export function weekdayIn(now: Date, timeZone: string): Weekday {
  return localTime(now, timeZone).day;
}
