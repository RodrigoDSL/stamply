// Atualiza os passes já salvos no Google Wallet (PATCH do loyaltyObject). Recebe o fetch para ser testado sem rede.
import type { buildLoyaltyObject } from "./walletRules.ts";

export const WALLET_API = "https://walletobjects.googleapis.com/walletobjects/v1";
type LoyaltyObject = ReturnType<typeof buildLoyaltyObject>;
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<Response>;

/** ok = atualizado; missing = o cliente nunca confirmou o passe no Google (404); failed = tentar de novo. */
export type PatchResult = { id: string; result: "ok" | "missing" | "failed"; status: number };

export async function patchLoyaltyObject(doFetch: Fetch, token: string, obj: LoyaltyObject): Promise<PatchResult> {
  const send = async () => {
    try {
      const r = await doFetch(`${WALLET_API}/loyaltyObject/${encodeURIComponent(obj.id)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ loyaltyPoints: obj.loyaltyPoints, textModulesData: obj.textModulesData, barcode: obj.barcode }),
      });
      await r.body?.cancel();
      return r.status;
    } catch {
      return 0; // sem rede
    }
  };
  let status = await send();
  if (status === 0 || status === 429 || status >= 500) status = await send(); // falha passageira: mais uma vez
  return { id: obj.id, status, result: status >= 200 && status < 300 ? "ok" : status === 404 ? "missing" : "failed" };
}

/** Em grupos de 10, para não estourar o limite do Google. */
export async function patchAll(doFetch: Fetch, token: string, objs: LoyaltyObject[]): Promise<PatchResult[]> {
  const out: PatchResult[] = [];
  for (let i = 0; i < objs.length; i += 10) {
    out.push(...await Promise.all(objs.slice(i, i + 10).map((o) => patchLoyaltyObject(doFetch, token, o))));
  }
  return out;
}

export function summary(rs: PatchResult[]) {
  const n = (k: PatchResult["result"]) => rs.filter((r) => r.result === k).length;
  return { updated: n("ok"), missing: n("missing"), failed: n("failed") };
}
