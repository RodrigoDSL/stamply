import { motion } from "framer-motion";
import { Gift, Star } from "lucide-react";
import { cn } from "@/lib/format";

/**
 * Cartela de selos: selos ganhos aparecem "carimbados" com leve rotação.
 * `fresh` = quantos dos últimos selos acabaram de chegar (animam em sequência).
 */
export function StampGrid({
  total,
  filled,
  fresh = 0,
  color = "#FF7A00",
  dark = false,
  size = "md"
}: {
  total: number;
  filled: number;
  fresh?: number;
  color?: string;
  dark?: boolean;
  size?: "sm" | "md";
}) {
  const shown = Math.min(Math.max(total, 1), 100);
  const cols = shown <= 5 ? shown : shown <= 8 ? 4 : shown <= 20 ? 5 : 10;
  const f = Math.min(filled, shown);
  return (
    <div className={cn("grid", size === "sm" ? "gap-1.5" : "gap-2.5 sm:gap-3")} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: shown }).map((_, i) => {
        const on = i < f;
        const isNew = on && i >= f - fresh;
        const last = i === shown - 1;
        const rot = ((i * 37) % 17) - 8;
        return (
          <div key={i} className="relative aspect-square">
            <div
              className={cn(
                "absolute inset-0 rounded-full border-2 border-dashed",
                dark ? "border-white/35 bg-surface/5" : "border-line bg-subtle",
                last && !on && (dark ? "border-solid border-brand-300/70" : "border-solid border-brand-300 bg-brand-500/10")
              )}
            >
              {last && !on && <Gift className={cn("absolute inset-0 m-auto h-1/2 w-1/2", dark ? "text-brand-300" : "text-brand-400")} />}
            </div>
            {on && (
              <motion.div
                initial={isNew ? { scale: 2.2, rotate: rot - 40, opacity: 0 } : false}
                animate={{ scale: 1, rotate: rot, opacity: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 14, delay: isNew ? (i - (f - fresh)) * 0.14 + 0.15 : 0 }}
                className="absolute inset-0 grid place-items-center rounded-full"
                style={{ background: dark ? "#fff" : color, boxShadow: `0 4px 12px -4px ${color}99` }}
              >
                <Star className="h-[55%] w-[55%]" style={{ color: dark ? color : "#fff" }} fill="currentColor" />
              </motion.div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Barra de progresso animada. */
export function Progress({ value, max, color = "#FF7A00", className }: { value: number; max: number; color?: string; className?: string }) {
  const p = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={cn("h-2.5 overflow-hidden rounded-full bg-subtle", className)} role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
    </div>
  );
}
