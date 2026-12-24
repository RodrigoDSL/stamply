import { motion } from "framer-motion";
import { useState } from "react";
import { cn } from "@/lib/format";

/** Barras verticais em HTML: escalam bem em qualquer largura e têm rótulo de valor ao tocar. */
export function Bars({
  values,
  labels,
  height = 180,
  highlight,
  format = (v: number) => v.toLocaleString("pt-BR"),
  labelEvery = 1,
  unit
}: {
  values: number[];
  labels: string[];
  height?: number;
  highlight?: number;
  format?: (v: number) => string;
  labelEvery?: number;
  unit?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...values);
  const gap = values.length > 40 ? "gap-px sm:gap-0.5" : "gap-[3px] sm:gap-1"; // muitas barras no celular: espaço menor para caber
  const peak = values.indexOf(Math.max(...values));
  return (
    <div>
      <div className={cn("relative flex items-end", gap)} style={{ height }}>
        {values.map((v, i) => {
          const on = hover === i;
          const strong = highlight !== undefined ? i === highlight : v > 0 && i === peak;
          return (
            <button
              key={i}
              type="button"
              className="group relative flex h-full min-w-0 flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              aria-label={`${labels[i]}: ${format(v)}${unit ? " " + unit : ""}`}
            >
              <motion.span
                className={cn("block w-full rounded-t-md", v === 0 ? "bg-ink-100" : strong ? "bg-brand-500" : "bg-brand-300", on && "bg-ink-800")}
                initial={{ height: 0 }}
                animate={{ height: v === 0 ? 3 : `${(v / max) * 100}%` }}
                transition={{ duration: 0.6, delay: Math.min(i, 30) * 0.012, ease: "easeOut" }}
              />
              {on && (
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink-800 px-2 py-1 text-xs font-semibold text-white">
                  {labels[i]} · {format(v)}{unit ? ` ${unit}` : ""}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className={cn("mt-2 flex h-4", gap)}>
        {labels.map((l, i) => (
          <span key={i} className="relative min-w-0 flex-1 text-center text-[11px] text-ink-400"><span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">{i % labelEvery === 0 ? l : ""}</span></span>
        ))}
      </div>
    </div>
  );
}

/** Linhas horizontais com valor (rankings). */
export function HBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{r.label}</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink-100">
              <motion.div className="h-full rounded-full bg-brand-500" initial={{ width: 0 }} animate={{ width: `${(r.value / max) * 100}%` }} transition={{ delay: i * 0.06 }} />
            </div>
          </div>
          <span className="font-display font-bold tabular-nums">{r.value.toLocaleString("pt-BR")}</span>
        </li>
      ))}
    </ul>
  );
}
