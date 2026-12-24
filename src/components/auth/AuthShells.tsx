import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Coffee, IceCreamBowl, Pizza, QrCode, Star, type LucideIcon } from "lucide-react";
import { usePartnerArea } from "@/lib/area";
import { cn } from "@/lib/format";
import { Logo } from "@/components/Logo";

type ShellProps = { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode };

/* ---------- Cliente: a carteira com os cartões das lojas ---------- */

// lojas fictícias, as mesmas da demonstração da página inicial
const CARDS: { store: string; icon: LucideIcon; stamps: number; card: string; on: string; off: string }[] = [
  { store: "Forno da Praça", icon: Pizza, stamps: 4, card: "bg-navy text-white", on: "bg-white text-navy", off: "border-white/40" },
  { store: "Açaí da Orla", icon: IceCreamBowl, stamps: 9, card: "bg-[#FFD3DF] text-navy", on: "bg-navy text-[#FFD3DF]", off: "border-navy/35" },
  { store: "Café Grão Fino", icon: Coffee, stamps: 7, card: "bg-white text-navy", on: "bg-brand-500 text-navy", off: "border-navy/30" }
];

function StoreCard({ c, i }: { c: (typeof CARDS)[number]; i: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { y: 220 }}
      animate={{ y: 0 }}
      transition={{ delay: 0.1 + i * 0.09, type: "spring", stiffness: 170, damping: 21 }}
      className={cn("absolute inset-x-[7%] h-60 rounded-[20px] px-5 pt-3.5 shadow-[0_-6px_18px_-8px_rgba(31,42,68,.45)] lg:pt-5", c.card,
        ["top-0", "top-[52px] lg:top-[104px]", "top-[104px] lg:top-[208px]"][i])}
    >
      <div className="flex items-center gap-2.5">
        <c.icon className="h-5 w-5 shrink-0" strokeWidth={2.3} />
        <span className="min-w-0 flex-1 truncate font-display text-lg font-bold leading-6">{c.store}</span>
        <span className="text-sm font-semibold tabular-nums">{c.stamps} de 10</span>
      </div>
      <div className="mt-4 hidden grid-cols-10 gap-1.5 lg:grid">
        {Array.from({ length: 10 }).map((_, n) => (
          <span key={n} className={cn("grid aspect-square place-items-center rounded-full", n < c.stamps ? c.on : `border-2 border-dashed ${c.off}`)}>
            {n < c.stamps && <c.icon className="h-[58%] w-[58%]" strokeWidth={2.4} />}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

function Wallet() {
  return (
    <div className="relative mx-auto h-[196px] w-full max-w-[460px] overflow-hidden lg:h-[420px]" aria-hidden>
      {CARDS.map((c, i) => <StoreCard key={c.store} c={c} i={i} />)}
      {/* bolso, com a costura */}
      <div className="absolute inset-x-0 bottom-0 h-[46px] rounded-t-[22px] bg-brand-700 p-2.5 pb-0 lg:h-[108px] lg:rounded-[26px] lg:pb-2.5">
        <div className="flex h-full items-center justify-center rounded-t-[14px] border-2 border-b-0 border-dashed border-white/40 lg:rounded-[18px] lg:border-b-2">
          <Logo light className="hidden lg:inline-flex" />
        </div>
      </div>
    </div>
  );
}

export function CustomerShell({ title, subtitle, children, footer }: ShellProps) {
  return (
    <div className="min-h-[100svh] bg-brand-500 text-navy lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(460px,1fr)] lg:bg-white">
      <div className="flex flex-col px-5 pt-5 safe-t lg:sticky lg:top-0 lg:min-h-[100svh] lg:self-start lg:justify-center lg:gap-10 lg:bg-brand-500 lg:px-12 lg:py-8">
        <Link to="/" aria-label="Stamply, início" className="mb-5 self-start focus-visible:outline-navy lg:hidden"><Logo className="text-navy" /></Link>
        <p className="mx-auto hidden w-full max-w-[460px] font-display text-[48px] font-extrabold leading-[1.02] tracking-[-.03em] [text-wrap:balance] lg:block">
          Todas as suas lojas num bolso só.
        </p>
        <Wallet />
      </div>
      <div className="flex flex-col bg-white px-5 pb-10 pt-8 sm:px-10 lg:min-h-[100svh] lg:py-10">
        <Link to="/" aria-label="Stamply, início" className="hidden self-start lg:block"><Logo className="text-navy" /></Link>
        <main className="auth-form mx-auto w-full max-w-[400px] lg:my-auto lg:py-8">
          <h1 className="text-[28px] font-extrabold leading-tight text-navy sm:text-[34px]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-ink-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="mt-8 border-t border-ink-100 pt-6 text-center text-sm text-ink-500">{footer}</p>}
        </main>
      </div>
    </div>
  );
}

/* ---------- Parceiro: a fachada da loja ---------- */

/** Toldo listrado: cada listra termina em meia-lua. */
function Awning() {
  return (
    <div className="flex h-16 overflow-hidden drop-shadow-[0_8px_8px_rgba(31,42,68,.22)] sm:h-[88px]" aria-hidden>
      {Array.from({ length: 26 }).map((_, i) => (
        <span key={i} className={cn("h-full min-w-[46px] flex-1 rounded-b-full sm:min-w-[64px]", i % 2 ? "bg-white" : "bg-brand-600")} />
      ))}
    </div>
  );
}

export function PartnerShell({ title, subtitle, children, footer, storeName }: ShellProps & { storeName?: string }) {
  usePartnerArea();
  const reduce = useReducedMotion();
  return (
    <div className="flex min-h-[100svh] flex-col bg-[#E4E8F7] text-navy">
      {/* letreiro */}
      <header className="bg-navy">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" aria-label="Stamply, início"><Logo light /></Link>
          <span className="text-sm font-semibold text-white/85">Portal do Parceiro</span>
        </div>
      </header>
      <Awning />

      <div className="mx-auto grid w-full max-w-6xl flex-1 content-start items-start gap-8 px-4 pb-8 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12 lg:pt-10">
        {/* vitrine */}
        <div className="sticky top-10 hidden h-[564px] flex-col justify-between overflow-hidden rounded-t-[28px] border-[10px] border-b-[18px] border-navy bg-[#C9D3F3] lg:flex" aria-hidden>
          <div className="absolute -left-10 top-0 h-[140%] w-24 rotate-[24deg] bg-white/25" />
          <div className="absolute left-24 top-0 h-[140%] w-8 rotate-[24deg] bg-white/25" />
          <div className="relative flex items-start justify-between gap-6 p-8">
            <p className="min-w-0 max-w-[9ch] break-words line-clamp-4 pb-2 font-display text-[60px] font-extrabold leading-[1] tracking-[-.03em] text-navy">
              {storeName?.trim() || "Hoje tem cliente voltando."}
            </p>
            {/* plaquinha */}
            <motion.div initial={reduce ? false : { rotate: 14 }} animate={{ rotate: -3 }} transition={{ type: "spring", stiffness: 50, damping: 4 }}
              className="shrink-0 origin-top pt-1">
              <svg viewBox="0 0 80 34" className="mx-auto -mb-1 block h-[34px] w-20 text-navy" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M8 33 40 4l32 29" /><circle cx="40" cy="4" r="2.5" fill="currentColor" /></svg>
              <div className="rounded-xl bg-brand-600 px-5 py-2.5 font-display text-xl font-bold text-white">Aberto</div>
            </motion.div>
          </div>
          {/* balcão */}
          <div className="relative">
            <div className="flex items-end justify-between gap-6 px-8">
              <div className="mb-5 rounded-2xl bg-white p-4 shadow-[0_10px_24px_-12px_rgba(31,42,68,.6)]">
                <p className="text-sm text-ink-500">Cliente no caixa</p>
                <p className="mt-0.5 font-display text-lg font-bold">Ana, 7 de 10 selos</p>
                <div className="mt-2.5 flex gap-1">
                  {Array.from({ length: 10 }).map((_, n) => (
                    <span key={n} className={cn("grid h-[18px] w-[18px] place-items-center rounded-full", n < 7 ? "bg-brand-600 text-white" : "border-2 border-dashed border-ink-200")}>
                      {n < 7 && <Star className="h-2.5 w-2.5" fill="currentColor" />}
                    </span>
                  ))}
                </div>
              </div>
              {/* display do QR */}
              <div className="w-32 rounded-t-2xl bg-navy px-3 pb-4 pt-3 text-center text-white">
                <div className="grid place-items-center rounded-lg bg-white p-2 text-navy"><QrCode className="h-20 w-20" strokeWidth={1.7} /></div>
                <p className="mt-2 text-sm font-semibold leading-tight">Junte selos aqui</p>
              </div>
            </div>
            <div className="h-7 bg-[#A9632E]" />
          </div>
        </div>

        {/* entrada */}
        <main className="auth-form mx-auto w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-[0_18px_40px_-24px_rgba(31,42,68,.55)] sm:p-9">
          <h1 className="text-[28px] font-bold leading-tight text-navy">{title}</h1>
          {subtitle && <p className="mt-1.5 text-ink-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="mt-7 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">{footer}</p>}
        </main>
      </div>
    </div>
  );
}
