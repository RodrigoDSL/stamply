/** Regras puras da Fase B no app (testadas com node --test). Só sintaxe TypeScript apagável. */

export type AutomationSettings = {
  reactivation_enabled: boolean;
  reactivation_days: number;
  reactivation_title: string;
  reactivation_message: string;
  reactivation_email: boolean;
  birthday_enabled: boolean;
  birthday_stamps: number;
  referral_enabled: boolean;
  referral_referrer_stamps: number;
  referral_friend_stamps: number;
};

export const REACTIVATION_DAYS = [14, 21, 30, 45, 60, 90] as const;

/** Mesmos limites do banco; devolve a primeira mensagem de erro ou null. */
export function automationProblem(s: AutomationSettings): string | null {
  if (!Number.isInteger(s.reactivation_days) || s.reactivation_days < 14 || s.reactivation_days > 180)
    return "Escolha entre 14 e 180 dias sem visita.";
  const t = s.reactivation_title.trim();
  const m = s.reactivation_message.trim();
  if (t.length < 2 || t.length > 80) return "O título da reativação precisa ter de 2 a 80 caracteres.";
  if (m.length < 2 || m.length > 240) return "A mensagem da reativação precisa ter de 2 a 240 caracteres.";
  if (!Number.isInteger(s.birthday_stamps) || s.birthday_stamps < 1 || s.birthday_stamps > 10)
    return "O presente de aniversário vai de 1 a 10 selos.";
  for (const n of [s.referral_referrer_stamps, s.referral_friend_stamps]) {
    if (!Number.isInteger(n) || n < 1 || n > 10) return "O bônus de indicação vai de 1 a 10 selos para cada um.";
  }
  return null;
}

/**
 * Data de nascimento digitada (AAAA-MM-DD do <input type="date">): válida, a partir de 1900,
 * e de alguém com pelo menos 13 anos em `today`. Devolve a mensagem de erro ou null.
 */
export function birthDateProblem(value: string, today: Date = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return "Informe uma data válida.";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "Informe uma data válida.";
  if (y < 1900) return "Informe uma data a partir de 1900.";
  const limit = new Date(Date.UTC(today.getUTCFullYear() - 13, today.getUTCMonth(), today.getUTCDate()));
  if (dt > limit) return "É preciso ter pelo menos 13 anos.";
  return null;
}

/** "15 de junho" para mostrar no perfil, sem o ano (dado pessoal à mostra só o necessário). */
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function birthdayLabel(value: string | null | undefined): string | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return m ? `${Number(m[3])} de ${MONTHS[Number(m[2]) - 1]}` : null;
}
