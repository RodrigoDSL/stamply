/** Quem abre o quê no painel. Funções puras. */
export type AppRole = "customer" | "restaurant" | "manager" | "staff";

export const STAFF_HOME = "/restaurant/caixa";
const STAFF_PATHS = new Set([STAFF_HOME, "/restaurant/qr-venda", "/restaurant/validar"]);

/** Cargos da equipe (nomes do banco) e como aparecem na tela. */
export type Cargo = "cashier" | "manager";
export const CARGO_LABEL: Record<Cargo, string> = { cashier: "Atendente", manager: "Gerente" };

/** Aparelho com PIN: vale o cargo de quem digitou o PIN, nunca acima da conta aberta. Sem ninguém, só o balcão. */
export const roleWithPin = (account: AppRole, cargo: Cargo | null): AppRole => (cargo === "manager" && account !== "staff" ? "manager" : "staff");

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
