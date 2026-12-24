import { motion } from "framer-motion";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/format";

export function StatCard({
  icon,
  label,
  value,
  delta,
  deltaSuffix = "%",
  hint,
  tone = "white",
  index = 0
}: {
  icon: ReactNode;
  label: string;
  value: string;
  delta?: number | null;
  deltaSuffix?: string;
  hint?: string;
  tone?: "white" | "brand" | "ink";
  index?: number;
}) {
  const bg = tone === "brand" ? "bg-brand-500 text-navy border-transparent" : tone === "ink" ? "bg-ink-900 text-white border-transparent" : "bg-surface";
  const sub = tone === "white" ? "text-ink-400" : tone === "brand" ? "text-navy" : "text-white/75";
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }}
      className={cn("rounded-xl border border-line p-5 shadow-[0_1px_2px_rgba(16,24,40,.06)]", bg)}>
      <div className="flex items-start justify-between">
        <div className={cn("grid h-10 w-10 place-items-center rounded-lg", tone === "white" ? "bg-brand-50 text-brand-700" : tone === "brand" ? "bg-navy/10" : "bg-white/15")}>{icon}</div>
        {delta !== undefined && delta !== null && (
          <span className={cn("chip", tone === "brand" ? "bg-navy text-white" : tone === "ink" ? "bg-white/15 text-white" : delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700")}>
            {delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {delta > 0 ? "+" : ""}{delta}{deltaSuffix}
          </span>
        )}
      </div>
      <p className={cn("mt-4 text-[13px] font-semibold", sub)}>{label}</p>
      <p className="mt-1 font-display text-[30px] font-bold leading-none tabular-nums">{value}</p>
      {hint && <p className={cn("mt-2 text-xs", sub)}>{hint}</p>}
    </motion.div>
  );
}
