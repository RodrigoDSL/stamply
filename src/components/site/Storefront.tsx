import { motion, useReducedMotion } from "framer-motion";
import { QrCode, Star } from "lucide-react";
import { cn } from "@/lib/format";

/** Toldo listrado da fachada: cada listra termina em meia-lua. */
export function Awning() {
  return (
    <div className="flex h-14 overflow-hidden drop-shadow-[0_8px_8px_rgba(13,19,34,.3)] sm:h-20" aria-hidden>
      {Array.from({ length: 40 }).map((_, i) => (
        <span key={i} className={cn("h-full w-[46px] shrink-0 rounded-b-full sm:w-16", i % 2 ? "bg-white" : "bg-brand-500")} />
      ))}
    </div>
  );
}

/** Vitrine da loja: letreiro, plaquinha e balcão com o QR. Só ilustração (fora da leitura de tela). */
export function ShopWindow({ lettering }: { lettering: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative flex h-[564px] flex-col justify-between overflow-hidden rounded-t-[28px] border-[10px] border-b-[18px] border-brand-500 bg-brand-50 text-navy" aria-hidden>
      <div className="absolute -left-10 top-0 h-[140%] w-24 rotate-[24deg] bg-white/80" />
      <div className="absolute left-24 top-0 h-[140%] w-8 rotate-[24deg] bg-white/80" />
      <div className="relative flex items-start justify-between gap-6 p-8">
        <p className="line-clamp-4 min-w-0 max-w-[9ch] break-words pb-2 font-display text-[60px] font-extrabold leading-[1] tracking-[-.03em]">{lettering}</p>
        <motion.div initial={reduce ? false : { rotate: 14 }} animate={{ rotate: -3 }} transition={{ type: "spring", stiffness: 50, damping: 4 }} className="shrink-0 origin-top pt-1">
          <svg viewBox="0 0 80 34" className="mx-auto -mb-1 block h-[34px] w-20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M8 33 40 4l32 29" /><circle cx="40" cy="4" r="2.5" fill="currentColor" />
          </svg>
          <div className="rounded-xl bg-navy px-5 py-2.5 font-display text-xl font-bold text-white">Aberto</div>
        </motion.div>
      </div>
      <div className="relative">
        <div className="flex items-end justify-between gap-6 px-8">
          <div className="mb-5 rounded-2xl bg-white p-4 shadow-[0_10px_24px_-12px_rgba(31,42,68,.6)]">
            <p className="text-sm text-ink-500">Cliente no caixa</p>
            <p className="mt-0.5 font-display text-lg font-bold">Ana, 7 de 10 selos</p>
            <div className="mt-2.5 flex gap-1">
              {Array.from({ length: 10 }).map((_, n) => (
                <span key={n} className={cn("grid h-[18px] w-[18px] place-items-center rounded-full", n < 7 ? "bg-brand-500 text-navy" : "border-2 border-dashed border-ink-200")}>
                  {n < 7 && <Star className="h-2.5 w-2.5" fill="currentColor" />}
                </span>
              ))}
            </div>
          </div>
          <div className="w-32 rounded-t-2xl bg-navy px-3 pb-4 pt-3 text-center text-white">
            <div className="grid place-items-center rounded-lg bg-white p-2 text-navy"><QrCode className="h-20 w-20" strokeWidth={1.7} /></div>
            <p className="mt-2 text-sm font-bold leading-tight">Junte selos aqui</p>
          </div>
        </div>
        <div className="h-7 bg-brand-700" />
      </div>
    </div>
  );
}
