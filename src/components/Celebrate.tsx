import { motion } from "framer-motion";
import { useMemo } from "react";
import { SEAL_PATH } from "./Seal";

/** Chuva de confete leve (SVG + framer-motion), sem dependências extras. */
export function Confetti({ count = 46 }: { count?: number }) {
  const pieces = useMemo(() => {
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const colors = ["#FF7A00", "#FFB066", "#1F2A44", "#FFD27A", "#4A5674"];
    return Array.from({ length: count }).map((_, i) => ({
      i,
      x: r() * 100,
      d: 1.6 + r() * 1.4,
      delay: r() * 0.35,
      rot: r() * 720 - 360,
      drift: r() * 120 - 60,
      w: 6 + r() * 6,
      h: 10 + r() * 8,
      c: colors[i % colors.length],
      round: r() > 0.7
    }));
  }, [count]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <motion.span
          key={p.i}
          className="absolute top-0 block"
          style={{ left: `${p.x}%`, width: p.w, height: p.round ? p.w : p.h, background: p.c, borderRadius: p.round ? 999 : 2 }}
          initial={{ y: -30, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: "105vh", x: p.drift, rotate: p.rot, opacity: [1, 1, 0.9, 0] }}
          transition={{ duration: p.d, delay: p.delay, ease: [0.2, 0.6, 0.4, 1] }}
        />
      ))}
    </div>
  );
}

/** Sucesso: o selo Stamply é carimbado, solta uma onda e o check se desenha. */
export function SuccessMark({ size = 96 }: { size?: number }) {
  return (
    <motion.svg width={size} height={size} viewBox="0 0 96 96" className="overflow-visible">
      <motion.circle cx="48" cy="48" r="44" fill="none" stroke="#FF7A00" strokeWidth="3" style={{ transformOrigin: "48px 48px" }}
        initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1.6, opacity: [0, 0.6, 0] }} transition={{ delay: 0.18, duration: 0.7, ease: "easeOut" }} />
      <motion.g style={{ transformOrigin: "48px 48px" }} initial={{ scale: 1.9, rotate: -24, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 20 }}>
        <path d={SEAL_PATH} transform="scale(.96)" fill="#FF7A00" />
        <circle cx="48" cy="48" r="35" fill="none" stroke="#fff" strokeOpacity=".3" strokeWidth="2" />
      </motion.g>
      <motion.path d="M30 49 l12 12 l24 -26" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"
        pathLength={1} strokeDasharray="1" initial={{ strokeDashoffset: 1 }} animate={{ strokeDashoffset: 0 }} transition={{ delay: 0.25, duration: 0.45 }} />
    </motion.svg>
  );
}

/** Número que conta até o valor final. */
export function CountUp({ value, className }: { value: number; className?: string }) {
  return (
    <motion.span key={value} className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      {value.toLocaleString("pt-BR")}
    </motion.span>
  );
}
