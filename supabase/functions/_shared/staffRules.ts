/** Regras puras dos convites de funcionário (testadas com node --test). */

/** E-mail em minúsculas e sem espaços, ou null se não parecer um e-mail. */
export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  if (e.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

/** Erro do convite do Supabase que significa "essa pessoa já tem conta" (não é falha). */
export const isExistingAccountError = (err: { message?: string } | null | undefined) =>
  !!err && /already|registered|exists/i.test(err.message ?? "");

/** Papel do convite: ausente = caixa (compatível com o app antigo); valor desconhecido = null (recusa). */
export function staffRole(v: unknown): "cashier" | "manager" | null {
  if (v === undefined || v === null) return "cashier";
  return v === "cashier" || v === "manager" ? v : null;
}
