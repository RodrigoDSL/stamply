/**
 * Endereço público do app. Todo QR Code (de venda e de resgate) aponta para cá.
 * Defina VITE_PUBLIC_APP_URL com o domínio publicado; sem ela, usamos a origem
 * atual e o painel avisa quando ela parece ser uma pré-visualização.
 */
const envUrl = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.replace(/\/+$/, "");

export const APP_URL = envUrl || window.location.origin;

export const appUrlFromEnv = Boolean(envUrl);

export function looksLikePreview(origin: string) {
  const h = new URL(origin).hostname;
  return (
    h === "localhost" ||
    h.startsWith("127.") ||
    h.includes("lovableproject.com") ||
    h.includes("preview") ||
    h.includes("--") ||
    h.endsWith(".webcontainer.io")
  );
}

/** QR de venda → o cliente abre /scan?c=TOKEN (funciona até com a câmera nativa do celular). */
export const saleQrUrl = (token: string) => `${APP_URL}/scan?c=${encodeURIComponent(token)}`;

/** QR de resgate → o caixa lê /r/TOKEN. */
export const redemptionQrUrl = (token: string) => `${APP_URL}/r/${token}`;

// Categorias fixas do sistema (src/lib/categories.ts): o lojista só escolhe desta lista.
export { CATEGORY_LABELS as CATEGORIES } from "./categories.ts";

export const TIMEZONES = [
  "America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Belem",
  "America/Fortaleza", "America/Recife", "America/Bahia", "America/Rio_Branco", "America/Noronha"
];

export const AUDIENCES: Record<string, string> = {
  all: "Todos os clientes",
  inactive_30: "Sumidos há 30+ dias",
  near_reward: "Perto de uma recompensa",
  new_30: "Novos (30 dias)",
  frequent: "Frequentes (4+ visitas/30 dias)",
  tier_gold: "Clientes Ouro (e Diamante)",
  tier_diamond: "Clientes Diamante",
  at_risk: "Em risco (fora do próprio ritmo)"
};

export const CHANNELS: Record<string, string> = {
  push: "Push (aviso no app)",
  whatsapp: "WhatsApp",
  email: "E-mail"
};

/** Contato do suporte. WhatsApp só aparece com VITE_SUPPORT_WHATSAPP definido. */
export const SUPPORT_EMAIL = "suporte@stamply.app";
export function supportWhatsApp(text: string, raw = import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined): string | null {
  const n = (raw ?? "").replace(/\D/g, "");
  return n.length >= 12 ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}
