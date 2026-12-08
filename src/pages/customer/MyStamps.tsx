import { useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import { AlarmClock, Bell, Flame, Gem, Gift, History, QrCode, ScanLine, Ticket } from "lucide-react";
import { toast } from "sonner";
import { rpc, supabase } from "@/lib/supabase";
import { TierBadge } from "@/components/TierBadge";
import { progressText, type MyTier } from "@/lib/tiers";
import { useAuth } from "@/auth/AuthProvider";
import { loadStores, availableRewards, type StoreCard } from "@/lib/customerData";
import { cardGoal } from "@/lib/cardGoal";
import { useLoad } from "@/lib/useLoad";
import { ago, faltam, plural } from "@/lib/format";
import { errorText, techError } from "@/lib/errors";
import { almostThere, CARD_SORTS, dormant, greeting, monthSummary, readyRewards, sortCards, type CardSort } from "@/lib/dashboard";
import { EmptyState, Page, Skeleton, StoreAvatar } from "@/components/ui";
import { StampGrid } from "@/components/StampGrid";
import type { CustomerOutlet } from "@/layouts/CustomerLayout";

type OpenCode = { id: string; reward_name: string; expires_at: string; restaurants: { name: string } | null };

export default function MyStamps() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const outlet = useOutletContext<CustomerOutlet | undefined>();
  const [sort, setSort] = useState<CardSort>("recent");
  const [busy, setBusy] = useState<string | null>(null);

  const { data, loading } = useLoad(() => loadStores(user!.id), [user?.id]);
  const tiers = useLoad(() => rpc<MyTier[]>("my_tiers").catch(() => [] as MyTier[]), [user?.id]);
  const extra = useLoad(async () => {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const [m, r] = await Promise.all([
      supabase.from("stamp_movements").select("kind, delta, created_at").eq("customer_id", user!.id).gte("created_at", since).limit(1000),
      supabase.from("redemptions").select("id, reward_name, expires_at, restaurants(name)")
        .eq("customer_id", user!.id).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("expires_at")
    ]);
    return {
      summary: monthSummary((m.data ?? []) as { kind: string; delta: number; created_at: string }[]),
      open: (r.data ?? []) as unknown as OpenCode[]
    };
  }, [user?.id]);

  const cards = (data ?? []).filter((s) => s.balance);
  const ready = readyRewards(cards);
  const near = almostThere(cards);
  const idle = dormant(cards);
  const myTiers = (tiers.data ?? []).filter((t) => t.enabled && cards.some((c) => c.restaurant.id === t.restaurant_id));
  const open = extra.data?.open ?? [];
  const sum = extra.data?.summary;
  const list = sortCards(cards, sort);
  const firstName = (profile?.full_name ?? "").trim().split(" ")[0];

  const redeem = async (rewardId: string) => {
    setBusy(rewardId);
    try {
      const res = await rpc<{ ok: boolean; id?: string; error?: string }>("create_redemption", { p_reward_id: rewardId });
      if (!res.ok) return toast.error(errorText(res.error ?? ""));
      nav(`/app/resgate/${res.id}`);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <Page className="space-y-4 px-5 pt-8 safe-t">
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
        <Skeleton className="h-60" />
      </Page>
    );
  }

  return (
    <Page className="px-5 pt-8 safe-t">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-ink-400">{greeting()}{firstName ? `, ${firstName}` : ""}</p>
          <h1 className="text-[28px] font-bold leading-tight">Meus selos</h1>
        </div>
        <Link to="/app/avisos" aria-label={outlet?.unread ? `Avisos, ${outlet.unread} novos` : "Avisos"}
          className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white ring-1 ring-ink-100">
          <Bell className="h-5 w-5" />
          {!!outlet?.unread && <span className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-white">{outlet.unread}</span>}
        </Link>
      </div>

      {cards.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Ticket />}
            title="Nenhum selo ainda"
            text="Depois de pagar, peça o QR de venda ao atendente e escaneie pelo botão do meio."
            action={<Link to="/app/escanear" className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-brand-500 px-5 font-semibold text-white"><ScanLine className="h-5 w-5" /> Escanear agora</Link>}
          />
        </div>
      ) : (
        <div className="mt-5 space-y-7">
          {/* Resumo do mês */}
          <section aria-labelledby="sum-t" className="rounded-3xl bg-ink-800 p-5 text-white">
            <div className="flex items-center justify-between">
              <h2 id="sum-t" className="text-sm font-semibold text-white/70">Seus últimos 30 dias</h2>
              <Link to="/app/historico" className="flex items-center gap-1 text-xs font-semibold text-white/70 hover:text-white"><History className="h-3.5 w-3.5" /> Histórico</Link>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Stat value={sum?.visits} label={sum?.visits === 1 ? "visita" : "visitas"} />
              <Stat value={sum?.stamps} label="selos ganhos" />
              <Stat value={sum?.redeemed} label={sum?.redeemed === 1 ? "prêmio usado" : "prêmios usados"} />
            </div>
          </section>

          {/* Atenção: códigos abertos e selos parados */}
          {(open.length > 0 || idle.length > 0) && (
            <Section icon={<AlarmClock className="h-4 w-4 text-amber-500" />} title="Atenção">
              {open.map((o) => (
                <Link key={o.id} to={`/app/resgate/${o.id}`} className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
                  <QrCode className="h-6 w-6 shrink-0 text-amber-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{o.reward_name}{o.restaurants ? ` · ${o.restaurants.name}` : ""}</p>
                    <p className="text-sm text-amber-800">Código aberto. Mostre no caixa antes de expirar.</p>
                  </div>
                  <span className="text-sm font-semibold text-amber-700">Abrir</span>
                </Link>
              ))}
              {idle.slice(0, 3).map(({ card, days }) => (
                <Link key={card.restaurant.id} to={`/app/loja/${card.restaurant.slug}`} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-100">
                  <StoreAvatar name={card.restaurant.name} color={card.restaurant.brand_color} size={40} />
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{plural(card.balance!.balance, "selo", "selos")}</span> esperando você em{" "}
                    <span className="font-semibold">{card.restaurant.name}</span>. Última visita há {days} dias.
                  </p>
                </Link>
              ))}
            </Section>
          )}

          {/* Pronto para resgatar */}
          {ready.length > 0 && (
            <Section icon={<Gift className="h-4 w-4 text-brand-500" />} title="Pronto para resgatar" count={ready.length}>
              <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1">
                {ready.map(({ card, reward }) => (
                  <div key={reward.id} className="w-[240px] shrink-0 snap-start rounded-3xl p-4 text-white" style={{ background: card.restaurant.brand_color }}>
                    <p className="truncate text-xs font-semibold text-white/80">{card.restaurant.name}</p>
                    <p className="mt-1 line-clamp-2 min-h-[48px] font-display text-lg font-bold leading-tight">{reward.name}</p>
                    <p className="text-xs text-white/80">{plural(reward.stamps_cost, "selo", "selos")}</p>
                    <button type="button" onClick={() => redeem(reward.id)} disabled={busy !== null}
                      className="mt-3 min-h-[44px] w-full rounded-2xl bg-white font-semibold text-ink-800 disabled:opacity-60">
                      {busy === reward.id ? "Gerando código..." : "Usar agora"}
                    </button>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Quase lá */}
          {near.length > 0 && (
            <Section icon={<Flame className="h-4 w-4 text-orange-500" />} title="Quase lá">
              {near.map(({ card, reward, missing, pct }) => (
                <Link key={card.restaurant.id} to={`/app/loja/${card.restaurant.slug}`} className="block rounded-2xl bg-white p-4 ring-1 ring-ink-100">
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate font-semibold">{card.restaurant.name}</p>
                    <p className="shrink-0 text-sm font-bold" style={{ color: card.restaurant.brand_color }}>{faltam(missing)}</p>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso para ${reward.name}`}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: card.restaurant.brand_color }} />
                  </div>
                  <p className="mt-1.5 text-xs text-ink-500">para {reward.name}</p>
                </Link>
              ))}
            </Section>
          )}

          {/* Níveis */}
          {myTiers.length > 0 && (
            <Section icon={<Gem className="h-4 w-4 text-violet-500" />} title="Seus níveis">
              <div className="divide-y divide-ink-100 rounded-2xl bg-white ring-1 ring-ink-100">
                {myTiers.map((t) => {
                  const c = cards.find((x) => x.restaurant.id === t.restaurant_id)!;
                  return (
                    <div key={t.restaurant_id} className="flex items-center gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{c.restaurant.name}</p>
                        <p className="text-xs text-ink-500">{progressText(t)} · {plural(t.visits, "visita", "visitas")} em 12 meses</p>
                      </div>
                      <TierBadge tier={t.tier} />
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Todos os cartões */}
          <Section icon={<Ticket className="h-4 w-4 text-ink-500" />} title="Todos os cartões" count={cards.length}>
            <div className="flex gap-2" role="radiogroup" aria-label="Ordenar cartões">
              {CARD_SORTS.map((o) => (
                <button key={o.value} type="button" role="radio" aria-checked={sort === o.value} onClick={() => setSort(o.value)}
                  className={`min-h-[36px] rounded-full border px-3.5 text-sm font-semibold ${sort === o.value ? "border-ink-800 bg-ink-800 text-white" : "border-ink-200 text-ink-500"}`}>
                  {o.label}
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-sm text-ink-500 ring-1 ring-ink-100">Nenhum cartão com prêmio liberado ainda.</p>
            ) : (
              list.map((s, i) => <StampCard key={s.restaurant.id} s={s} i={i} tier={tiers.data?.find((x) => x.restaurant_id === s.restaurant.id && x.enabled)} />)
            )}
          </Section>
        </div>
      )}
    </Page>
  );
}

function Stat({ value, label }: { value: number | undefined; label: string }) {
  return (
    <div className="rounded-2xl bg-white/10 px-2 py-3">
      <p className="font-display text-2xl font-extrabold">{value ?? "–"}</p>
      <p className="text-[11px] leading-tight text-white/70">{label}</p>
    </div>
  );
}

function Section({ icon, title, count, children }: { icon: React.ReactNode; title: string; count?: number; children: React.ReactNode }) {
  const id = "sec-" + title.toLowerCase().replace(/\W+/g, "-");
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-500">
        {icon} {title}{count !== undefined && <span className="rounded-full bg-ink-100 px-2 text-xs text-ink-500">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function StampCard({ s, i, tier }: { s: StoreCard; i: number; tier: MyTier | undefined }) {
  const bal = s.balance!.balance;
  const { goal: need, next: nx } = cardGoal(s.rewards, bal, s.program?.stamps_required);
  const av = availableRewards(s.rewards, bal);
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 6) * 0.05 }}>
      <Link to={`/app/loja/${s.restaurant.slug}`} className="block">
        <div className="ticket-wrap">
          <div className="ticket bg-white" style={{ ["--notch-y" as string]: "88px" }}>
            <div className="flex h-[88px] items-center gap-3 px-5">
              <StoreAvatar name={s.restaurant.name} color={s.restaurant.brand_color} size={52} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-bold">{s.restaurant.name}</p>
                {tier ? <TierBadge tier={tier.tier} className="mt-1" /> : null}
                <p className="text-sm text-ink-400">Última visita {ago(s.balance!.last_visit_at)}</p>
              </div>
              <div className="text-right">
                <p className="font-display text-2xl font-extrabold" style={{ color: s.restaurant.brand_color }}>{bal}</p>
                <p className="-mt-1 text-xs text-ink-400">de {need}</p>
              </div>
            </div>
            <div className="mx-5 border-t-2 border-dashed border-ink-100" />
            <div className="p-5">
              <StampGrid total={need} filled={bal} color={s.restaurant.brand_color} size="sm" />
              <p className="mt-4 text-sm font-semibold">
                {av.length > 0 ? (
                  <span className="flex items-center gap-1.5 text-brand-600"><Gift className="h-4 w-4" /> {av.length === 1 ? `${av[0].name} liberado` : `${av.length} recompensas liberadas`}</span>
                ) : nx ? (
                  <span className="text-ink-500">{bal} de {need} selos · {faltam(nx.stamps_cost - bal).toLowerCase()} para {nx.name}</span>
                ) : (
                  <span className="text-ink-500">{bal} de {need} selos</span>
                )}
              </p>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
