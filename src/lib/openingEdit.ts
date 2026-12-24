/** Edição do horário de funcionamento em Configurações. Puro, testado com node --test. */
import { WEEKDAYS, type DayHours, type OpeningSchedule } from "./openStatus.ts";

/** Muda um campo do dia. Digitar a hora em um dia fechado abre o dia, com um palpite para o outro campo. */
export function editDay(day: DayHours | null, change: Partial<DayHours>): DayHours | null {
  if (day) return { ...day, ...change };
  const { open, close } = change;
  if (open) return { open, close: open < "18:00" ? "18:00" : open < "23:00" ? "23:00" : "02:00" };
  if (close) return { open: close > "08:00" ? "08:00" : "18:00", close };
  return null;
}

export const copyToAllDays = (h: DayHours): OpeningSchedule =>
  Object.fromEntries(WEEKDAYS.map((d) => [d, { ...h }])) as OpeningSchedule;
