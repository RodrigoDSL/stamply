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
  const bg = tone === "brand" ? "bg-gradient-to-br from-brand-500 to-brand-400 text-white border-transparent" : tone === "ink" ? "bg-ink-800 text-white border-transparent" : "bg-white";
  const sub = tone === "white" ? "text-ink-400" : "text-white/75";
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06 }}
      className={cn("rounded-3xl border border-ink-100 p-5 shadow-ticket", bg)}>
      <div className="flex items-start justify-between">
        <div className={cn("grid h-11 w-11 place-items-center rounded-2xl", tone === "white" ? "bg-brand-50 text-brand-600" : "bg-white/15")}>{icon}</div>
        {delta !== undefined && delta !== null && (
          <span className={cn("chip", tone !== "white" ? "bg-white/15 text-white" : delta >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700")}>
            {delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            {delta > 0 ? "+" : ""}{delta}{deltaSuffix}
          </span>
        )}
      </div>
      <p className="mt-4 font-display text-[32px] font-extrabold leading-none tabular-nums">{value}</p>
      <p className={cn("mt-1.5 text-sm font-medium", sub)}>{label}</p>
      {hint && <p className={cn("mt-0.5 text-xs", sub)}>{hint}</p>}
    </motion.div>
  );
}
