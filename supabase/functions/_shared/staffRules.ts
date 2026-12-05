/** Regras puras dos convites de funcionário (testadas com node --test). */

/** E-mail em minúsculas e sem espaços, ou null se não parecer um e-mail. */
export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  if (e.length > 254) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}
