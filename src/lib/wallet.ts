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

// Caixa: atualiza o cartão do cliente que acabou de ser lido (selo dado ou resgate). Nunca bloqueia nem lança erro.
export function syncWalletCard(restaurantId: string, card: string): void {
  if (!googleWalletOn()) return;
  Promise.resolve()
    .then(() => supabase.functions.invoke("wallet-google", { body: { action: "sync_card", restaurant_id: restaurantId, card } }))
    .catch(() => undefined);
}

// Cliente trocou o código: espera a carteira atualizar. false = o cartão salvo pode estar com o código antigo.
export async function refreshWallet(restaurantId: string): Promise<boolean> {
  if (!googleWalletOn()) return true;
  try {
    const { data, error } = await supabase.functions.invoke("wallet-google", { body: { action: "sync", restaurant_id: restaurantId } });
    if (error) return (error as { context?: { status?: number } }).context?.status === 503; // carteira não configurada
    return !data?.failed;
  } catch {
    return false;
  }
}

// Atualiza o cartão salvo depois de selo ou resgate. Nunca bloqueia nem lança erro.
export function syncWallet(restaurantId: string): void {
  if (!googleWalletOn()) return;
  Promise.resolve()
    .then(() => supabase.functions.invoke("wallet-google", { body: { action: "sync", restaurant_id: restaurantId } }))
    .catch(() => undefined);
}

/**
 * A loja mudou a cartela ou os prêmios: atualiza o cartão salvo quando o cliente abre a loja no app.
 * `shown` é o que o cartão mostra; só chama o Google quando isso muda, e tenta de novo na próxima se falhar.
 */
export async function syncWalletIfChanged(userId: string, restaurantId: string, shown: string): Promise<void> {
  if (!googleWalletOn()) return;
  const key = `stamply.wallet.${userId}.${restaurantId}`;
  try {
    if (localStorage.getItem(key) === shown) return;
    if (await refreshWallet(restaurantId)) localStorage.setItem(key, shown);
  } catch { /* sem armazenamento: a carteira segue atualizando em selo e resgate */ }
}
