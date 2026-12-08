import { useState } from "react";
import { Wallet } from "lucide-react";
import { googleWalletOn, saveToGoogleWallet } from "@/lib/wallet";

export function GoogleWalletButton({ restaurantId }: { restaurantId: string }) {
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  if (!googleWalletOn() || hidden) return null;

  const go = async () => {
    setBusy(true);
    setErr(false);
    const r = await saveToGoogleWallet(restaurantId);
    setBusy(false);
    if ("url" in r) window.open(r.url, "_blank", "noopener");
    else if ("unavailable" in r) setHidden(true);
    else setErr(true);
  };

  return (
    <div>
      <button type="button" onClick={go} disabled={busy} aria-label="Adicionar ao Google Wallet"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-black px-5 font-semibold text-white disabled:opacity-60">
        <Wallet className="h-5 w-5" aria-hidden /> {busy ? "Abrindo…" : "Adicionar ao Google Wallet"}
      </button>
      {err && <p role="alert" className="mt-2 text-sm text-bad">Não foi possível abrir o Google Wallet. Tente de novo.</p>}
    </div>
  );
}
