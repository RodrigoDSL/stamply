import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Coffee, Crown, IceCreamBowl, MonitorSmartphone, Pizza, Users, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";
import { SITES } from "@/lib/site";
import { Logo } from "@/components/Logo";
import { Awning, ShopWindow } from "@/components/site/Storefront";

type ShellProps = { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode };

/* ---------- Cliente: a carteira com os cartões das lojas ---------- */

// lojas fictícias, as mesmas da demonstração da página inicial
const CARDS: { store: string; icon: LucideIcon; stamps: number; card: string; on: string; off: string }[] = [
  { store: "Forno da Praça", icon: Pizza, stamps: 4, card: "bg-navy text-white", on: "bg-brand-500 text-navy", off: "border-white/45" },
  { store: "Açaí da Orla", icon: IceCreamBowl, stamps: 9, card: "bg-brand-200 text-navy", on: "bg-navy text-brand-200", off: "border-navy/45" },
  { store: "Café Grão Fino", icon: Coffee, stamps: 7, card: "bg-white text-navy", on: "bg-brand-500 text-navy", off: "border-navy/35" }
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
        <div className="flex h-full items-center justify-center rounded-t-[14px] border-2 border-b-0 border-dashed border-white/45 lg:rounded-[18px] lg:border-b-2">
          <Logo light className="hidden lg:inline-flex" />
        </div>
      </div>
    </div>
  );
}

export function CustomerShell({ title, subtitle, children, footer }: ShellProps) {
  return (
    <div className="flex min-h-[100svh] flex-col bg-brand-500 text-navy lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(460px,1fr)] lg:bg-white">
      <div className="flex flex-col px-5 pt-5 safe-t lg:sticky lg:top-0 lg:min-h-[100svh] lg:self-start lg:justify-center lg:gap-10 lg:bg-brand-500 lg:px-12 lg:py-8">
        <Link to={SITES.customer.home} aria-label="Stamply, início" className="mb-5 self-start focus-visible:outline-navy lg:hidden"><Logo className="text-navy" /></Link>
        <p className="mx-auto hidden w-full max-w-[460px] font-display text-[48px] font-extrabold leading-[1.02] tracking-[-.03em] [text-wrap:balance] lg:block">
          Todas as suas lojas num bolso só.
        </p>
        <Wallet />
      </div>
      <div className="flex flex-1 flex-col bg-white px-5 pb-10 pt-8 sm:px-10 lg:min-h-[100svh] lg:py-10">
        <Link to={SITES.customer.home} aria-label="Stamply, início" className="hidden self-start lg:block"><Logo className="text-navy" /></Link>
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

const ACCESS: { icon: LucideIcon; who: string; how: string }[] = [
  { icon: Crown, who: "Dono", how: "Entra com o próprio e-mail e vê tudo, do caixa ao plano." },
  { icon: Users, who: "Gerente e atendente", how: "Cada um usa o próprio e-mail. Quem define o cargo é o dono." },
  { icon: MonitorSmartphone, who: "Tablet do balcão", how: "Com a conta já aberta, a equipe escolhe o nome e digita o PIN." }
];

/** Quem entra e como: a loja não divide uma senha só. */
function AccessList({ className }: { className?: string }) {
  return (
    <section aria-labelledby="acesso-t" className={className}>
      <h2 id="acesso-t" className="font-display text-xl font-bold text-white lg:text-2xl">Cada pessoa com o seu acesso</h2>
      <ul className="mt-5 grid gap-5 lg:grid-cols-3">
        {ACCESS.map((a) => (
          <li key={a.who} className="flex gap-3 lg:block">
            <a.icon className="h-6 w-6 shrink-0 text-brand-400" aria-hidden />
            <div className="lg:mt-3"><p className="font-semibold text-white">{a.who}</p><p className="mt-0.5 text-sm text-white/75">{a.how}</p></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Login: a tela do caixa na parede da loja. */
function LoginScene() {
  return (
    <div>
      <p className="font-display text-[42px] font-extrabold leading-[1] tracking-[-.03em] text-white">Hoje tem cliente voltando.</p>
      <div className="mt-6 rounded-3xl bg-brand-500 p-5 pb-0">
        <img src="/site/caixa.webp" width={1280} height={775} alt="" className="block aspect-[1280/560] w-full rounded-t-xl border-[6px] border-b-0 border-ink-950 object-cover object-top" />
      </div>
    </div>
  );
}

/** Cadastro mostra a vitrine com o nome digitado; login mostra quem entra e como. */
export function PartnerShell({ title, subtitle, children, footer, storeName, login = false }: ShellProps & { storeName?: string; login?: boolean }) {
  return (
    <div className="flex min-h-[100svh] flex-col bg-navy text-navy">
      {/* letreiro */}
      <header className="bg-ink-950">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to={SITES.partner.home} aria-label="Stamply, início"><Logo light /></Link>
          <span className="text-sm font-semibold text-white/85">Portal do Parceiro</span>
        </div>
      </header>
      <Awning />

      <div className="mx-auto grid w-full max-w-6xl flex-1 content-start items-start gap-8 px-4 pb-8 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12 lg:pt-10">
        <div className="hidden lg:block">
          {login ? <><LoginScene /><AccessList className="mt-7" /></> : <ShopWindow lettering={storeName?.trim() || "Hoje tem cliente voltando."} />}
        </div>

        {/* entrada */}
        <main className="auth-form mx-auto w-full max-w-[440px] rounded-2xl bg-white p-6 shadow-[0_18px_40px_-24px_rgba(13,19,34,.7)] sm:p-9">
          <h1 className="text-[28px] font-bold leading-tight text-navy">{title}</h1>
          {subtitle && <p className="mt-1.5 text-ink-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <p className="mt-7 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">{footer}</p>}
        </main>
        {login && <AccessList className="mx-auto w-full max-w-[440px] px-2 lg:hidden" />}
      </div>
    </div>
  );
}
