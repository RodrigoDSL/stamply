import { Gem, Medal } from "lucide-react";
import { cn } from "@/lib/format";
import { progressText, TIER_LABEL, type MyTier, type Tier } from "@/lib/tiers";

const COLORS: Record<Tier, string> = {
  bronze: "bg-amber-100 text-amber-900",
  silver: "bg-slate-200 text-slate-800",
  gold: "bg-yellow-300 text-yellow-950",
  diamond: "bg-gradient-to-r from-cyan-200 to-violet-200 text-violet-950"
};

export function TierBadge({ tier, className }: { tier: Tier; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", COLORS[tier], className)}>
      {tier === "diamond" ? <Gem className="h-3.5 w-3.5" aria-hidden /> : <Medal className="h-3.5 w-3.5" aria-hidden />} {TIER_LABEL[tier]}
    </span>
  );
}

/** Selo do nível com o progresso até o próximo (cliente). */
export function TierProgress({ t }: { t: MyTier }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <TierBadge tier={t.tier} />
      <span className="text-xs text-ink-500">{progressText(t)}</span>
    </div>
  );
}
