// Regras puras do cartão de fidelidade no Google Wallet (Loyalty Class/Object).
export type WalletStore = { id: string; slug: string; name: string; logo_url: string | null };

const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, "");

export function objectId(issuer: string, customerId: string, storeId: string): string {
  return `${issuer}.${safe(customerId)}-${safe(storeId)}`;
}

export function classId(issuer: string, storeId: string): string {
  return `${issuer}.loja-${safe(storeId)}`;
}

// Uma regra só (igual a src/lib/cardGoal.ts): o tamanho da cartela configurado em Recompensas.
export const walletGoal = (stampsRequired: number | null | undefined): number =>
  stampsRequired && stampsRequired > 0 ? stampsRequired : 10;

/** "3 de 10 selos"; com mais selos que espaços, só o saldo. */
export const stampsText = (balance: number, goal: number): string =>
  balance > goal ? `${balance} selos` : `${balance} de ${goal} selos`;

export function buildLoyaltyObject(p: {
  issuer: string; customerId: string; store: WalletStore; balance: number; goal: number;
  nextRewardName: string | null; card: { token: string; short_code: string };
}) {
  return {
    id: objectId(p.issuer, p.customerId, p.store.id),
    classId: classId(p.issuer, p.store.id),
    state: "ACTIVE",
    loyaltyPoints: { label: "Selos", balance: { string: stampsText(p.balance, p.goal) } },
    textModulesData: [{ id: "premio", header: "Próximo prêmio", body: p.nextRewardName ?? "Sem prêmio ativo" }],
    // o QR leva só o código aleatório do cartão (customer_cards.token); embaixo, o código curto para digitar
    barcode: { type: "QR_CODE", value: p.card.token, alternateText: p.card.short_code },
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

export type WalletInput =
  | { action: "save" | "sync"; restaurantId: string }
  | { action: "sync_card"; restaurantId: string; cardCode: string }
  | { action: "resync_all"; apply: boolean }
  | { error: string };

/** Código do cartão a partir da URL do QR (…?cartao=<código>) ou do código puro. */
export function cardCodeOf(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const t = text.trim();
  const typed = t.replace(/[\s-]/g, "");
  return t.match(/[?&]cartao=([A-Za-z0-9]+)/)?.[1] ?? (/^[A-Za-z0-9]{1,64}$/.test(typed) ? typed : null);
}

export function parseWalletInput(b: unknown): WalletInput {
  const o = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
  // só lista, a não ser que venha apply: true
  if (o.action === "resync_all") return { action: "resync_all", apply: o.apply === true };
  if (o.action !== "save" && o.action !== "sync" && o.action !== "sync_card") return { error: "action inválida" };
  const id = typeof o.restaurant_id === "string" ? o.restaurant_id.trim().slice(0, 64) : "";
  if (!id) return { error: "Informe restaurant_id." };
  if (o.action === "sync_card") {
    const cardCode = cardCodeOf(o.card);
    return cardCode ? { action: "sync_card", restaurantId: id, cardCode } : { error: "Informe o cartão." };
  }
  return { action: o.action, restaurantId: id };
}
