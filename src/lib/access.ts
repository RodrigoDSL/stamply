/** Quem abre o quê no painel. Funções puras. */
export type AppRole = "customer" | "restaurant" | "staff";

export const STAFF_HOME = "/restaurant/qr-venda";
const STAFF_PATHS = new Set([STAFF_HOME, "/restaurant/validar"]);

export function canOpen(role: AppRole | null, path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (role === "restaurant") return p === "/restaurant" || p.startsWith("/restaurant/");
  if (role === "staff") return STAFF_PATHS.has(p);
  return false;
}

export function homeForRole(role: AppRole | null): string {
  return role === "restaurant" ? "/restaurant" : role === "staff" ? STAFF_HOME : "/app";
}

export function pickRole(roles: readonly string[]): AppRole | null {
  if (roles.includes("restaurant")) return "restaurant";
  if (roles.includes("staff")) return "staff";
  if (roles.includes("customer")) return "customer";
  return null;
}
