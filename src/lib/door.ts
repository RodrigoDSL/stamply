import type { AppRole } from "./access.ts";

/** As duas portas de entrada: cliente e loja (dono, gerente e caixa). */
export type Door = "customer" | "restaurant";

export const doorOf = (role: AppRole): Door => (role === "customer" ? "customer" : "restaurant");
export const loginOf = (door: Door) => (door === "restaurant" ? "/restaurant/login" : "/login");
