/** Quem abre o quê no painel. Funções puras. */
export type AppRole = "customer" | "restaurant" | "manager" | "staff";

export const STAFF_HOME = "/restaurant/qr-venda";
const STAFF_PATHS = new Set([STAFF_HOME, "/restaurant/validar", "/restaurant/caixa"]);

export function canOpen(role: AppRole | null, path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (role === "restaurant") return p === "/restaurant" || p.startsWith("/restaurant/");
  // gerente: todo o painel, menos a tela de boas-vindas do dono
  if (role === "manager") return (p === "/restaurant" || p.startsWith("/restaurant/")) && p !== "/restaurant/boas-vindas";
  if (role === "staff") return STAFF_PATHS.has(p);
  return false;
}

export function homeForRole(role: AppRole | null): string {
  return role === "restaurant" || role === "manager" ? "/restaurant" : role === "staff" ? STAFF_HOME : "/app";
}

/** Painel completo (dono ou gerente). */
export function isAdmin(role: AppRole | null): boolean {
  return role === "restaurant" || role === "manager";
}

export function pickRole(roles: readonly string[]): AppRole | null {
  if (roles.includes("restaurant")) return "restaurant";
  if (roles.includes("staff")) return "staff";
  if (roles.includes("customer")) return "customer";
  return null;
}
