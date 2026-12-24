import { useEffect, useId, useState, type ReactNode } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/format";

/** Contorno do selo Stamply (lacre de borda ondulada) em um quadro de 100 × 100. */
export const SEAL_PATH = (() => {
  const waves = 12, steps = 144;
  const pts = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    const r = 45.6 + 3.2 * Math.cos(waves * a);
    return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`;
  });
  return `M${pts.join("L")}Z`;
})();

/** Estrela do logo, centrada no selo. */
export const STAR_PATH = "M50 27l7 14.4 15.8 2.2-11.5 11 2.8 15.7L50 62.8l-14.1 7.5 2.8-15.7-11.5-11L43 41.4z";

/** Selo sólido com conteúdo no centro. A cor vem de `text-*` (currentColor) ou de `color`. */
export function Seal({ size, color, className, children }: { size?: number; color?: string; className?: string; children?: ReactNode }) {
  return (
    <span className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden><path d={SEAL_PATH} fill={color ?? "currentColor"} /></svg>
      {children !== undefined && <span className="relative grid place-items-center">{children}</span>}
    </span>
  );
}

/** Selo gigante, tom sobre tom, que sai pela borda do bloco (decorativo). */
export function SealBackdrop({ className, spin = true }: { className?: string; spin?: boolean }) {
  return (
    <motion.svg viewBox="0 0 100 100" className={cn("pointer-events-none absolute", className)} aria-hidden
      animate={spin ? { rotate: 360 } : undefined} transition={{ duration: 120, ease: "linear", repeat: Infinity }}>
      <path d={SEAL_PATH} fill="currentColor" />
      <circle cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="1.6" style={{ mixBlendMode: "multiply" }} opacity=".5" />
      <path d={STAR_PATH} fill="currentColor" opacity=".55" />
    </motion.svg>
  );
}

/** Progresso até o prêmio: a borda do selo vai sendo pintada; completa, vira selo cheio. */
export function SealProgress({ value, max, size = 84, children }: { value: number; max: number; size?: number; children: ReactNode }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const done = pct >= 1;
  const clip = useId();
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}
      role="progressbar" aria-valuenow={Math.min(value, max)} aria-valuemin={0} aria-valuemax={max} aria-label="Progresso para o prêmio">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <defs><clipPath id={clip}><path d={SEAL_PATH} /></clipPath></defs>
        <path d={SEAL_PATH} className={done ? "fill-brand-500" : "fill-brand-500/15"} />
        {!done && (
          <motion.circle cx="50" cy="50" r="42" fill="none" className="stroke-brand-500" strokeWidth="18" transform="rotate(-90 50 50)"
            clipPath={`url(#${clip})`} pathLength={1} strokeDasharray="1 1"
            initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 1 - pct }} transition={{ duration: 1, delay: 0.2, ease: [0.2, 0.8, 0.2, 1] }} />
        )}
        {!done && <circle cx="50" cy="50" r="33" className="fill-surface" />}
      </svg>
      <span className={cn("relative grid place-items-center", done && "text-navy")}>{children}</span>
    </span>
  );
}

/** Número que sobe até o valor. Com "reduzir movimento" ligado, já aparece pronto. */
export function CountTo({ value }: { value: number }) {
  const still = useReducedMotion();
  const [n, setN] = useState(value);
  useEffect(() => {
    if (still || value < 2) return setN(value);
    const c = animate(0, value, { duration: 0.8, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => { c.stop(); setN(value); };
  }, [value, still]);
  return <>{n.toLocaleString("pt-BR")}</>;
}
