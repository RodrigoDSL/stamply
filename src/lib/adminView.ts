/** Painel da plataforma: situação de cada loja. Puro. */
export type AdminStore = {
  id: string; name: string; slug: string; city: string | null; category: string | null; created_at: string; is_active: boolean;
  plan: string | null; status: string | null; trial_ends_at: string | null; paid_until: string | null;
  last_stamp_at: string | null; stamps_30d: number; customers: number;
};
export type Health = "ativa" | "parada" | "nova" | "inativa";
export type Billing = "pagante" | "teste" | "vencida" | "cancelada" | "sem plano";

const DAY = 86_400_000;

export function storeHealth(s: AdminStore, now: Date): Health {
  if (!s.is_active) return "inativa";
  if (!s.last_stamp_at) return now.getTime() - Date.parse(s.created_at) < 14 * DAY ? "nova" : "parada";
  return now.getTime() - Date.parse(s.last_stamp_at) > 14 * DAY ? "parada" : "ativa";
}

export function storeBilling(s: AdminStore, now: Date): Billing {
  const t = now.getTime();
  if (s.status === "active") return !s.paid_until || Date.parse(s.paid_until) > t ? "pagante" : "vencida";
  if (s.status === "trialing") return !s.trial_ends_at || Date.parse(s.trial_ends_at) > t ? "teste" : "vencida";
  if (s.status === "canceled") return "cancelada";
  return "sem plano";
}

export const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
