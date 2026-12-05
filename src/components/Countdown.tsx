import { useEffect, useRef } from "react";
import { useNow } from "@/lib/useLoad";
import { cn } from "@/lib/format";

/** Contagem regressiva mm:ss com anel de progresso. */
export function Countdown({ until, total, onEnd, className }: { until: string; total: number; onEnd?: () => void; className?: string }) {
  const now = useNow(500);
  const left = Math.max(0, new Date(until).getTime() - now);
  const ended = useRef(false);
  useEffect(() => {
    if (left === 0 && !ended.current) {
      ended.current = true;
      onEnd?.();
    }
    if (left > 0) ended.current = false;
  }, [left, onEnd]);
  const s = Math.ceil(left / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  const frac = total > 0 ? left / total : 0;
  const r = 20, c = 2 * Math.PI * r;
  const low = s <= 60;
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)} aria-live="off">
      <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="5" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={low ? "#dc2626" : "#FF7A00"} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)} style={{ transition: "stroke-dashoffset .5s linear" }} />
      </svg>
      <div>
        <div className={cn("font-display text-2xl font-bold tabular-nums", low && "text-red-600")}>{mm}:{ss}</div>
        <div className="text-xs opacity-70">{left === 0 ? "expirado" : "para expirar"}</div>
      </div>
    </div>
  );
}
