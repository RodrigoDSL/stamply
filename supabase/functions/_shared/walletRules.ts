// Regras puras do cartão de fidelidade no Google Wallet (Loyalty Class/Object).
export type WalletStore = { id: string; slug: string; name: string; logo_url: string | null };

const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, "");

export function objectId(issuer: string, customerId: string, storeId: string): string {
  return `${issuer}.${safe(customerId)}-${safe(storeId)}`;
}

export function classId(issuer: string, storeId: string): string {
  return `${issuer}.loja-${safe(storeId)}`;
}

// Mesma regra da tela de selo (scanGoal): próximo prêmio, senão o maior já liberado, senão a cartela.
export function walletGoal(balance: number, rewards: { stamps_cost: number }[], stampsRequired: number): number {
  const costs = rewards.map((r) => r.stamps_cost).filter((c) => c > 0);
  const next = costs.filter((c) => c > balance);
  if (next.length) return Math.min(...next);
  if (costs.length) return Math.max(...costs);
  return stampsRequired > 0 ? stampsRequired : 10;
}

export function buildLoyaltyObject(p: {
  issuer: string; customerId: string; store: WalletStore; balance: number; goal: number;
  nextRewardName: string | null; appUrl: string; cardCode?: string | null;
}) {
  return {
    id: objectId(p.issuer, p.customerId, p.store.id),
    classId: classId(p.issuer, p.store.id),
    state: "ACTIVE",
    loyaltyPoints: { label: "Selos", balance: { string: `${p.balance} de ${p.goal} selos` } },
    textModulesData: [{ id: "premio", header: "Próximo prêmio", body: p.nextRewardName ?? "Sem prêmio ativo" }],
    // ?cartao=: código aleatório do cartão (wallet_passes.card_code), lido pelo caixa em "Validar resgate"
    barcode: { type: "QR_CODE", value: `${p.appUrl}/app/loja/${p.store.slug}${p.cardCode ? `?cartao=${encodeURIComponent(p.cardCode)}` : ""}` },
  };
}

export function buildLoyaltyClass(p: { issuer: string; store: WalletStore; appUrl: string }) {
  return {
    id: classId(p.issuer, p.store.id),
    issuerName: "Stamply",
    programName: p.store.name,
    hexBackgroundColor: "#1F2A44",
    reviewStatus: "UNDER_REVIEW",
    // o Google exige logo: sem logo da loja, usa o ícone do Stamply
    programLogo: { sourceUri: { uri: p.store.logo_url || `${p.appUrl}/icons/icon-512.png` } },
  };
}

export function saveJwtClaims(saEmail: string, origin: string, cls: object, obj: object, nowSec: number) {
  return {
    iss: saEmail, aud: "google", typ: "savetowallet", iat: nowSec, origins: [origin],
    payload: { loyaltyClasses: [cls], loyaltyObjects: [obj] },
  };
}

export type WalletInput = { action: "save" | "sync"; restaurantId: string } | { error: string };

export function parseWalletInput(b: unknown): WalletInput {
  const o = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
  if (o.action !== "save" && o.action !== "sync") return { error: "action inválida" };
  const id = typeof o.restaurant_id === "string" ? o.restaurant_id.trim().slice(0, 64) : "";
  if (!id) return { error: "Informe restaurant_id." };
  return { action: o.action, restaurantId: id };
}
