import { motion } from "framer-motion";
import { Gift } from "lucide-react";
import { cn } from "@/lib/format";
import { SEAL_PATH, STAR_PATH } from "./Seal";

/**
 * Cartela: cada compra vira um selo de lacre com a estrela do Stamply.
 * Espaço vazio é o mesmo selo, liso e em tom claro; o último guarda o prêmio.
 * `fresh` = quantos dos últimos selos acabaram de chegar (são carimbados em sequência, com impacto).
 */
export function StampGrid({
  total,
  filled,
  fresh = 0,
  dark = false,
  size = "md"
}: {
  total: number;
  filled: number;
  fresh?: number;
  dark?: boolean;
  size?: "sm" | "md";
}) {
  const shown = Math.min(Math.max(total, 1), 100);
  // o selo é sempre o laranja do Stamply: a cor da loja pode ser escura ou clara demais e sumir no fundo
  const fill = "#FF7A00";
  const cols = shown <= 5 ? shown : shown <= 8 ? 4 : shown <= 20 ? 5 : 10;
  const f = Math.min(filled, shown);
  return (
    <div className={cn("grid", size === "sm" ? "gap-2" : "gap-2.5 sm:gap-3")} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: shown }).map((_, i) => {
        const on = i < f;
        const isNew = on && i >= f - fresh;
        const last = i === shown - 1;
        const rot = ((i * 37) % 17) - 8;
        const delay = isNew ? 0.35 + (i - (f - fresh)) * 0.22 : Math.min(i, 20) * 0.035;
        return (
          <div key={i} className="relative aspect-square">
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
              <path d={SEAL_PATH} className={last ? (dark ? "fill-brand-500/25" : "fill-brand-500/15") : dark ? "fill-white/10" : "fill-line/70"} />
            </svg>
            {last && !on && <Gift className={cn("absolute inset-0 m-auto h-[42%] w-[42%]", dark ? "text-brand-300" : "text-accent")} />}
            {on && (
              <>
                {/* onda do carimbo, só nos selos que acabaram de chegar */}
                {isNew && (
                  <motion.span className="absolute inset-0 rounded-full" style={{ border: `3px solid ${fill}` }} aria-hidden
                    initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1.7, opacity: [0, 0.6, 0] }} transition={{ delay: delay + 0.12, duration: 0.6, ease: "easeOut" }} />
                )}
                <motion.svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden
                  initial={isNew ? { scale: 2.4, rotate: rot - 25, opacity: 0 } : { scale: 0.5, rotate: rot - 12, opacity: 0 }}
                  animate={{ scale: 1, rotate: rot, opacity: 1 }}
                  transition={isNew ? { type: "spring", stiffness: 520, damping: 22, delay } : { type: "spring", stiffness: 420, damping: 24, delay }}>
                  <path d={SEAL_PATH} fill={fill} />
                  <circle cx="50" cy="50" r="36" fill="none" stroke="#1F2A44" strokeOpacity=".22" strokeWidth="2" />
                  <path d={STAR_PATH} fill="#1F2A44" />
                </motion.svg>
              </>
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
    <div className={cn("h-2 overflow-hidden rounded-full bg-line/70", className)} role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.9, delay: 0.15, ease: [0.2, 0.8, 0.2, 1] }} />
    </div>
  );
}
