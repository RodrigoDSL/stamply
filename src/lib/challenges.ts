/** Desafios com prazo (puro, testado com node --test). */

export type StoreChallenge = { id: string; title: string; visits_needed: number; ends_at: string; bonus_stamps: number; progress: number; completed: boolean };
export type OwnerChallenge = { id: string; title: string; visits_needed: number; starts_at: string; ends_at: string; bonus_stamps: number; archived_at: string | null; completed_count: number };

const ERRORS: Record<string, string> = {
  invalid_title: "O título precisa ter de 2 a 80 caracteres.",
  invalid_visits: "Escolha de 2 a 30 visitas.",
  invalid_period: "O prazo precisa terminar no futuro e durar no máximo 90 dias.",
  too_few_days: "Prazo curto demais: conta 1 visita por dia, então o prazo precisa ter pelo menos um dia por visita.",
  invalid_bonus: "O bônus vai de 1 a 20 selos.",
  too_many: "Já existem 3 desafios ativos. Encerre um para criar outro.",
  not_restaurant: "Só a loja pode criar desafios."
};

export const challengeError = (code: string) => ERRORS[code] ?? "Não foi possível criar o desafio.";

export const progressPct = (progress: number, needed: number) => (needed > 0 ? Math.min(100, Math.round((progress / needed) * 100)) : 0);

const DAY = 86_400_000;
export function endsText(iso: string, now = new Date()): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const d = Math.round((day(new Date(iso)) - day(now)) / DAY);
  if (d <= 0) return "Termina hoje";
  if (d === 1) return "Termina amanhã";
  return `Faltam ${d} dias`;
}
