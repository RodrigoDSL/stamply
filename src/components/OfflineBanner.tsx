import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Faixa fixa quando o aparelho fica sem internet: QR e selos dependem da conexão. */
export function OfflineBanner() {
  const [off, setOff] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  useEffect(() => {
    const on = () => setOff(false);
    const down = () => setOff(true);
    addEventListener("online", on);
    addEventListener("offline", down);
    return () => { removeEventListener("online", on); removeEventListener("offline", down); };
  }, []);
  if (!off) return null;
  return (
    <div role="alert" className="fixed inset-x-0 top-0 z-[70] flex items-center justify-center gap-2 bg-red-600 px-4 py-2 text-sm font-semibold text-white safe-t">
      <WifiOff className="h-4 w-4" /> Sem internet. Selos e resgates voltam a funcionar quando a conexão voltar.
    </div>
  );
}
