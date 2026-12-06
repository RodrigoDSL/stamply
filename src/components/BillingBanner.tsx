import { Link } from "react-router-dom";
import { AlertTriangle, Info } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { bannerFor, type Sub } from "@/lib/billing";
import { cn } from "@/lib/format";

const TONES = {
  info: "border-brand-200 bg-brand-50 text-brand-800",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-800"
};

/** Faixa no topo do painel: teste acabando, pagamento atrasado ou painel bloqueado. */
export function BillingBanner() {
  const { data } = useLoad(() => rpc<Sub | null>("my_subscription").catch(() => null), []);
  const b = data ? bannerFor(data) : null;
  if (!b) return null;
  const Icon = b.tone === "info" ? Info : AlertTriangle;
  return (
    <div role={b.tone === "info" ? "status" : "alert"} className={cn("mb-6 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm", TONES[b.tone])}>
      <Icon className="h-5 w-5 shrink-0" />
      <p className="min-w-0 flex-1 font-medium">{b.text}</p>
      <Link to="/restaurant/plano" className="font-semibold underline underline-offset-2">Ver planos</Link>
    </div>
  );
}
