import { supabase } from "@/lib/supabase";

// Liga o botão só quando a carteira estiver configurada (VITE_GOOGLE_WALLET=1 na Vercel).
export const googleWalletOn = () => import.meta.env.VITE_GOOGLE_WALLET === "1";

export type SaveResult = { url: string } | { unavailable: true } | { error: true };

export async function saveToGoogleWallet(restaurantId: string): Promise<SaveResult> {
  try {
    const { data, error } = await supabase.functions.invoke("wallet-google", { body: { action: "save", restaurant_id: restaurantId } });
    if (error) return (error as { context?: { status?: number } }).context?.status === 503 ? { unavailable: true } : { error: true };
    return data?.url ? { url: data.url as string } : { error: true };
  } catch {
    return { error: true };
  }
}

// Atualiza o cartão salvo depois de selo ou resgate. Nunca bloqueia nem lança erro.
export function syncWallet(restaurantId: string): void {
  if (!googleWalletOn()) return;
  Promise.resolve()
    .then(() => supabase.functions.invoke("wallet-google", { body: { action: "sync", restaurant_id: restaurantId } }))
    .catch(() => undefined);
}
