import type { AppRole } from "./access.ts";

/** As duas portas de entrada: cliente e loja (dono, gerente e caixa). */
export type Door = "customer" | "restaurant";

export const doorOf = (role: AppRole): Door => (role === "customer" ? "customer" : "restaurant");
/** Papel da conta nesta porta. Quem é da equipe e também cliente tem os dois. */
export const roleAt = (roles: readonly AppRole[], door: Door): AppRole | null => roles.find((r) => doorOf(r) === door) ?? null;
export const loginOf = (door: Door) => (door === "restaurant" ? "/restaurant/login" : "/login");
