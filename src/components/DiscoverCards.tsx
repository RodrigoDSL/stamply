import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Flag, Gift, Heart, ScanLine, Stamp, UtensilsCrossed } from "lucide-react";
import type { StoreCard } from "@/lib/customerData";
import { categoryLabel } from "@/lib/categories";
import { openStatus } from "@/lib/openStatus";
import { distanceLabel } from "@/lib/geo";
import { brl, cn, initials, plural } from "@/lib/format";
import { storeRewardRows, type Highlight, type myPrizes } from "@/lib/discoverView";
import type { MenuItem, Reward } from "@/lib/types";
import { Photo } from "./Photo";
import { Progress } from "./StampGrid";
import { Seal, SealBackdrop, SealProgress } from "./Seal";
import { Sheet } from "./ui";

export type Place = StoreCard & { km: number | null; hitIds: string[]; id: string; menuHits: MenuItem[] };
type Prize = ReturnType<typeof myPrizes<StoreCard>>[number];

/** Fileira que desliza de lado no celular, com o próximo cartão aparecendo na borda. */
export function Shelf({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="px-5 text-xl font-bold">{title}</h2>
      {text && <p className="px-5 text-sm text-muted">{text}</p>}
      <ul className="no-scrollbar mt-3 flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-2">{children}</ul>
    </section>
  );
}

const HL = {
  ready: { icon: Gift, cta: "Usar agora" },
  challenge: { icon: Flag, cta: "Ver desafio" },
  campaign: { icon: Stamp, cta: "Ver promoção" },
  first: { icon: ScanLine, cta: "Escanear" }
} as const;

/** Destaques do momento, só com o que é real: prêmio pronto, desafio com prazo, promoção valendo hoje. */
export function Highlights({ items }: { items: Highlight[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Destaques" className="mt-6">
      <ul className="no-scrollbar flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-1">
        {items.map((h, i) => {
          const { icon: Icon, cta } = HL[h.kind];
          const orange = h.kind === "ready";
          return (
            <motion.li key={h.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 240, damping: 28, delay: i * 0.08 }}
              className={cn("shrink-0 snap-start", items.length === 1 ? "w-full" : "w-[86%] sm:w-[400px]")}>
              <Link to={h.to} className={cn("relative flex h-full min-h-[148px] items-center gap-4 overflow-hidden rounded-3xl p-5", orange ? "bg-brand-500 text-navy" : "bg-navy text-white dark:ring-1 dark:ring-white/10")}>
                <SealBackdrop className={cn("-right-14 -top-16 h-56 w-56", orange ? "text-navy/[.08]" : "text-white/[.06]")} />
                <div className="relative min-w-0 flex-1">
                  <p className={cn("truncate text-sm font-semibold", orange ? "text-navy" : "text-white/75")}>{h.store}</p>
                  <p className="mt-0.5 line-clamp-2 font-display text-xl font-bold leading-tight">{h.title}</p>
                  <p className={cn("mt-1 line-clamp-2 text-sm", orange ? "text-navy" : "text-white/75")}>{h.text}</p>
                  <span className={cn("mt-3 inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-sm font-bold", orange ? "bg-navy text-white" : "bg-brand-500 text-navy")}>{cta} <ArrowRight className="h-4 w-4" /></span>
                </div>
                {h.progress ? (
                  <span className="relative grid h-[88px] w-[88px] shrink-0 place-items-center [&_circle.fill-surface]:fill-navy">
                    <SealProgress value={h.progress[0]} max={h.progress[1]} size={88}><span className="font-display text-xl font-extrabold">{h.progress[0]}<span className="text-sm text-white/70">/{h.progress[1]}</span></span></SealProgress>
                  </span>
                ) : (
                  <Seal size={76} className={cn("shrink-0", orange ? "text-navy" : "text-brand-500")}><Icon className={cn("h-8 w-8", orange ? "text-brand-500" : "text-navy")} /></Seal>
                )}
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

/** Prêmio em cartão com foto; sem foto, o selo mostra quanto já foi preenchido. */
export function PrizeCard({ p }: { p: Prize }) {
  const { reward, store } = p;
  const bal = Math.min(store.balance?.balance ?? 0, reward.stamps_cost);
  const ready = p.status === "ready";
  const state = p.status === "out_of_stock" ? "Esgotado" : ready ? "Pode resgatar" : p.missing === 1 ? "Falta 1 selo" : `Faltam ${p.missing} selos`;
  return (
    <li className="w-[176px] shrink-0 snap-start">
      <Link to={`/app/loja/${store.restaurant.slug}?recompensa=${reward.id}`} className="block h-full overflow-hidden rounded-3xl bg-surface ring-1 ring-line transition-transform duration-200 active:scale-[.97]">
        <div className="relative h-[116px]">
          {reward.image_url ? (
            <Photo src={reward.image_url} alt={reward.name} fallback={<Gift className="h-8 w-8" />} />
          ) : (
            <div className="grid h-full place-items-center bg-brand-500/10">
              <SealProgress value={ready ? reward.stamps_cost : bal} max={reward.stamps_cost} size={84}>
                {ready ? <Gift className="h-8 w-8" /> : <span className="font-display text-lg font-extrabold">{bal}<span className="text-xs text-muted">/{reward.stamps_cost}</span></span>}
              </SealProgress>
            </div>
          )}
          {ready && reward.image_url && <Seal size={44} className="absolute right-2 top-2 text-brand-500"><Gift className="h-5 w-5 text-navy" /></Seal>}
        </div>
        <div className="p-3">
          <p className="truncate font-semibold">{reward.name}</p>
          <p className="truncate text-xs text-muted">{store.restaurant.name} · {plural(reward.stamps_cost, "selo", "selos")}</p>
          <Progress className="mt-2.5 !h-1.5" value={ready ? reward.stamps_cost : bal} max={reward.stamps_cost} />
          <p className={cn("mt-1.5 text-xs font-bold", ready ? "text-ok" : p.status === "missing" ? "text-accent" : "text-muted")}>{state}</p>
        </div>
      </Link>
    </li>
  );
}

/** Item do cardápio na vitrine: leva para a loja já com o item aberto. */
export function DishCard({ item, store }: { item: MenuItem; store: StoreCard["restaurant"] }) {
  return (
    <li className="w-[152px] shrink-0 snap-start">
      <Link to={`/app/loja/${store.slug}?item=${item.id}`} className="block transition-transform duration-200 active:scale-[.97]">
        <div className="h-[120px] overflow-hidden rounded-3xl ring-1 ring-line">
          <Photo src={item.image_url} alt={item.name} color={store.brand_color} fallback={<UtensilsCrossed className="h-7 w-7" />} />
        </div>
        <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug">{item.name}</p>
        <p className="font-display font-bold">{brl(item.price)}</p>
        <p className="truncate text-xs text-muted">{store.name}</p>
      </Link>
    </li>
  );
}

/** Loja com capa, logo, situação e os prêmios dela. */
export function PlaceCard({ s, now, fav, onFav }: { s: Place; now: Date; fav: boolean; onFav: () => void }) {
  const r = s.restaurant;
  const { rows, more } = storeRewardRows(s, s.hitIds, 2);
  const st = r.opening_schedule ? openStatus(r.opening_schedule, now, r.timezone || "America/Sao_Paulo") : null;
  return (
    <article aria-label={r.name} className="group relative flex flex-col overflow-hidden rounded-3xl bg-surface ring-1 ring-line">
      <div className="relative h-32 overflow-hidden">
        <div className={cn("h-full transition-transform duration-500 group-hover:scale-[1.04]", st && !st.open && "opacity-60 grayscale-[.6]")}>
          <Photo src={r.cover_url} alt="" color={r.brand_color} fallback={<Seal size={92} className="text-white/20"><span className="font-display text-2xl font-bold text-white">{initials(r.name)}</span></Seal>} />
        </div>
        {st && <span className={cn("absolute left-3 top-3 rounded-full bg-surface px-2.5 py-1 text-xs font-bold", st.open ? "text-ok" : "text-muted")}>{st.label}</span>}
      </div>
      <button type="button" onClick={onFav} aria-pressed={fav} aria-label={fav ? `Remover ${r.name} dos favoritos` : `Salvar ${r.name} nos favoritos`}
        className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-surface text-accent transition-transform active:scale-75">
        <Heart className="h-5 w-5" fill={fav ? "currentColor" : "none"} />
      </button>
      <Link to={`/app/loja/${r.slug}`} className="relative flex items-center gap-3 px-4 pb-3 pt-3">
        <span className="-mt-9 grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-surface ring-4 ring-surface">
          <Photo src={r.logo_url} alt={`Logo ${r.name}`} color={r.brand_color} className="rounded-xl object-contain" fallback={<span className="font-display font-bold">{initials(r.name)}</span>} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-lg font-bold leading-tight">{r.name}</span>
          <span className="flex flex-wrap gap-x-1.5 text-xs text-muted">
            <span>{categoryLabel(r.category)}</span>
            {s.km !== null ? <span>· {distanceLabel(s.km)}</span> : r.city && <span>· {r.city}</span>}
          </span>
        </span>
        {s.balance && <span className="shrink-0 rounded-full bg-brand-500/15 px-2.5 py-1 text-xs font-bold text-accent">{plural(s.balance.balance, "selo", "selos")}</span>}
      </Link>
      <ul className="divide-y divide-line border-t border-line">
        {s.menuHits.slice(0, 2).map((m) => (
          <li key={m.id}>
            <Link to={`/app/loja/${r.slug}?item=${m.id}`} className="flex min-h-[48px] items-center gap-2.5 bg-brand-500/10 px-4 text-sm">
              <UtensilsCrossed className="h-4 w-4 shrink-0 text-accent" /><span className="min-w-0 flex-1 truncate font-semibold">{m.name}</span><span className="font-bold">{brl(m.price)}</span>
            </Link>
          </li>
        ))}
        {rows.map((x) => <li key={x.reward.id} className={x.highlight ? "bg-brand-500/10" : ""}><RewardRow slug={r.slug} reward={x.reward} ready={x.status === "ready" && !!s.balance} out={x.status === "out_of_stock"} missing={s.balance ? x.missing : null} /></li>)}
      </ul>
      {more > 0 && <Link to={`/app/loja/${r.slug}`} className="border-t border-line px-4 py-3 text-sm font-semibold text-accent">+{plural(more, "recompensa", "recompensas")}</Link>}
    </article>
  );
}

function RewardRow({ slug, reward, ready, out, missing }: { slug: string; reward: Reward; ready: boolean; out: boolean; missing: number | null }) {
  return (
    <Link to={`/app/loja/${slug}?recompensa=${reward.id}`} className="flex min-h-[48px] items-center gap-2.5 px-4 text-sm">
      <Gift className={cn("h-4 w-4 shrink-0", ready ? "text-ok" : "text-brand-500")} />
      <span className="min-w-0 flex-1 truncate font-semibold">{reward.name}</span>
      <span className={cn("shrink-0 text-xs font-bold", ready ? "text-ok" : "text-muted")}>
        {out ? "Esgotada" : ready ? "Pode resgatar" : missing ? (missing === 1 ? "Falta 1 selo" : `Faltam ${missing} selos`) : plural(reward.stamps_cost, "selo", "selos")}
      </span>
    </Link>
  );
}

/** Cardápio da loja: foto à direita, busca quando a lista é grande e o item abre em detalhe. */
export function StoreMenu({ items, color, openId, onOpen, onClose }: { items: MenuItem[]; color: string; openId: string | null; onOpen: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const list = items.filter((m) => norm(`${m.name} ${m.description ?? ""}`).includes(norm(q.trim())));
  const item = items.find((m) => m.id === openId) ?? null;
  return (
    <>
      {items.length > 6 && <input type="search" className="input mb-3" aria-label="Buscar no cardápio" placeholder="Buscar no cardápio" value={q} onChange={(e) => setQ(e.target.value)} />}
      {list.length === 0 && <p className="text-sm text-muted">Nada com “{q.trim()}” no cardápio.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => onOpen(m.id)} className="flex h-full w-full items-center gap-3 rounded-3xl bg-surface p-3 text-left ring-1 ring-line transition-transform active:scale-[.98]">
              <span className="min-w-0 flex-1 pl-1">
                <span className="line-clamp-2 font-semibold leading-snug">{m.name}</span>
                {m.description && <span className="mt-0.5 line-clamp-2 text-sm text-muted">{m.description}</span>}
                <span className="mt-1.5 block font-display font-bold">{brl(m.price)}</span>
              </span>
              <span className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl"><Photo src={m.image_url} alt="" color={color} fallback={<UtensilsCrossed className="h-7 w-7" />} /></span>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!item} onClose={onClose} title={item?.name}>
        {item && (
          <>
            <div className="h-60 overflow-hidden rounded-3xl"><Photo src={item.image_url} alt={item.name} color={color} fallback={<UtensilsCrossed className="h-12 w-12" />} /></div>
            <p className="mt-4 font-display text-2xl font-bold">{brl(item.price)}</p>
            {item.description && <p className="mt-1 text-muted">{item.description}</p>}
            <p className="mt-4 rounded-2xl bg-brand-500/10 p-4 text-sm">Peça no balcão e escaneie o QR do caixa depois de pagar para ganhar seus selos.</p>
          </>
        )}
      </Sheet>
    </>
  );
}
