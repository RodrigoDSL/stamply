import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, Clock, Gift, QrCode, Repeat, ScanLine, Stamp, Star, Users, Zap } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loadNames, loadProgram, loadRewards, loadStats, WEEKDAYS } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { ReviewsCard } from "@/components/ReviewsCard";
import { ago, change, dayLabel, num, pct, plural } from "@/lib/format";
import { isGain, movementText } from "@/lib/movement";
import { hourWindow } from "@/lib/storeTime";
import type { Movement } from "@/lib/types";
import { Button, EmptyState, LoadError, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { StatCard } from "@/components/StatCard";
import { FirstSteps } from "@/components/FirstSteps";
import { MonthlyGoal } from "@/components/MonthlyGoal";
import { hasAddressOf, onboardingSteps, shouldShowWizard, WIZARD_SKIP_KEY, type OnboardingInput } from "@/lib/onboarding";
import { Bars, HBars } from "@/components/Charts";

export default function Dashboard() {
  const { restaurant, role } = useAuth();
  const nav = useNavigate();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const stats = useLoad(() => loadStats(Number(days)), [days]);
  const setup = useLoad(async () => {
    const [p, earned] = await Promise.all([
      loadProgram(restaurant!.id),
      supabase.from("stamp_movements").select("id", { count: "exact", head: true }).eq("restaurant_id", restaurant!.id).eq("kind", "earn")
    ]);
    if (earned.error) throw earned.error;
    const rw = p ? await loadRewards(p.id) : [];
    const input: OnboardingInput = {
      activeRewards: rw.filter((r) => r.is_active).length,
      hasCover: !!restaurant!.cover_url,
      hasSchedule: !!restaurant!.opening_schedule,
      hasAddress: hasAddressOf(restaurant!),
      stampsGiven: earned.count ?? 0
    };
    return input;
  }, [restaurant?.id, restaurant?.cover_url, restaurant?.opening_schedule, restaurant?.address, restaurant?.latitude]);

  // sem recompensa e sem ter pulado: o assistente de boas-vindas vem primeiro
  useEffect(() => {
    if (role === "restaurant" && restaurant && setup.data && shouldShowWizard(setup.data, localStorage.getItem(WIZARD_SKIP_KEY(restaurant.id)) === "1")) {
      nav("/restaurant/boas-vindas", { replace: true });
    }
  }, [setup.data, restaurant?.id, role]);
  const feed = useLoad(async () => {
    const { data, error } = await supabase.from("stamp_movements").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false }).limit(12);
    if (error) throw error;
    const moves = (data ?? []) as Movement[];
    return { moves, names: await loadNames(moves.map((m) => m.customer_id)) };
  }, [restaurant?.id]);

  // atividade e números ao vivo
  useEffect(() => {
    if (!restaurant) return;
    const ch = supabase
      .channel("dash-" + restaurant.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "stamp_movements", filter: `restaurant_id=eq.${restaurant.id}` }, () => {
        feed.reload(true);
        setup.reload(true);
        stats.reload(true);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id]);

  const s = stats.data;
  const hours = hourWindow(s?.by_hour ?? []);

  return (
    <Page>
      <PageHeader
        title="Início"
        subtitle={`${restaurant?.name} · desempenho do programa de fidelidade`}
        actions={
          <>
            <Segmented value={days} onChange={setDays} options={[{ value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }, { value: "90", label: "90 dias" }]} />
            <Link to="/restaurant/qr-venda"><Button icon={<Zap className="h-5 w-5" />}>Gerar QR de venda</Button></Link>
          </>
        }
      />

      {setup.data && <FirstSteps steps={onboardingSteps(setup.data)} />}

      <MonthlyGoal />

      {stats.error && !s ? <div className="mb-6"><LoadError title="Não foi possível carregar os números" onRetry={() => stats.reload()} /></div> : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {!s ? stats.error ? null : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[164px]" />)
        ) : (
          <>
            <StatCard index={0} tone="brand" icon={<Users className="h-5 w-5" />} label="Clientes ativos" value={num(s.active_customers)} delta={change(s.active_customers, s.active_customers_prev)} hint={`${plural(s.new_customers, "novo", "novos")} no período`} />
            <StatCard index={1} icon={<Stamp className="h-5 w-5" />} label="Selos emitidos" value={num(s.stamps_issued)} delta={change(s.stamps_issued, s.stamps_issued_prev)} hint={plural(s.visits, "visita", "visitas")} />
            <StatCard index={2} icon={<Gift className="h-5 w-5" />} label="Resgates" value={num(s.redemptions_confirmed)} hint={s.redemptions_pending ? `${s.redemptions_pending} aguardando no caixa` : plural(s.stamps_redeemed, "selo usado", "selos usados")} />
            <StatCard index={3} tone="ink" icon={<Repeat className="h-5 w-5" />} label="Taxa de retorno" value={pct(s.return_rate)}
              delta={s.return_rate !== null && s.return_rate_prev !== null ? Math.round((s.return_rate - s.return_rate_prev) * 10) / 10 : null} deltaSuffix=" p.p."
              hint="Clientes que vieram em 2 ou mais dias" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">Selos por dia</h2>
              {s && <span className="text-sm text-ink-400">Média de {s.avg_stamps_per_visit?.toLocaleString("pt-BR") ?? "0"} selos por visita</span>}
            </div>
            <div className="mt-5">
              {s ? (
                <Bars
                  values={s.daily.map((d) => d.stamps)}
                  labels={s.daily.map((d) => dayLabel(d.date))}
                  labelEvery={s.daily.length > 31 ? 10 : s.daily.length > 14 ? 5 : 1}
                  unit="selos"
                />
              ) : stats.error ? (
                <p className="text-sm text-ink-400">Sem dados agora.</p>
              ) : (
                <Skeleton className="h-[200px]" />
              )}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-brand-500" /><h2 className="text-lg font-bold">Horários de movimento</h2></div>
            <p className="mt-1 text-sm text-ink-400">Visitas por hora do dia e dia da semana, no horário da loja. Cada cliente conta uma vez por dia.</p>
            {s ? (
              s.visits === 0 ? (
                <p className="mt-6 text-sm text-ink-400">Sem visitas no período ainda.</p>
              ) : (
                <div className="mt-5 grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <Bars values={hours.values} labels={hours.values.map((_, i) => `${i + hours.start}h`)} height={140} labelEvery={3} unit="visitas" />
                  <Bars values={s.by_weekday} labels={WEEKDAYS} height={140} unit="visitas" />
                </div>
              )
            ) : stats.error ? (
              <p className="mt-5 text-sm text-ink-400">Sem dados agora.</p>
            ) : (
              <Skeleton className="mt-5 h-[160px]" />
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          {restaurant && <ReviewsCard restaurantId={restaurant.id} />}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-brand-500" /><h2 className="text-lg font-bold">Atividade recente</h2></div>
              <Link to="/restaurant/clientes" className="text-sm font-semibold text-brand-600">Ver tudo</Link>
            </div>
            <div className="mt-4">
              {feed.error && !feed.data ? (
                <LoadError onRetry={() => feed.reload()} />
              ) : !feed.data ? (
                <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
              ) : feed.data.moves.length === 0 ? (
                <EmptyState icon={<QrCode />} title="Nenhuma atividade ainda" text="Gere um QR de venda depois do pagamento para o cliente ganhar selos." />
              ) : (
                <ul className="divide-y divide-dashed divide-ink-100">
                  {feed.data.moves.map((m, i) => (
                    <motion.li key={m.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 py-3">
                      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${isGain(m) ? "bg-brand-50 text-brand-600" : m.kind === "redeem" ? "bg-ink-800 text-white" : "bg-ink-100 text-ink-500"}`}>
                        {m.kind === "redeem" ? <Gift className="h-4 w-4" /> : isGain(m) ? <Star className="h-4 w-4" fill="currentColor" /> : <Clock className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{feed.data!.names[m.customer_id] ?? "Cliente"}</p>
                        <p className="text-xs text-ink-400">{movementText(m)} · {ago(m.created_at)}</p>
                      </div>
                      <span className={`font-display font-bold ${m.delta > 0 ? "text-brand-600" : "text-ink-500"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</span>
                    </motion.li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Recompensas mais resgatadas</h2>
            <div className="mt-4">
              {s?.top_rewards.length ? <HBars rows={s.top_rewards.map((r) => ({ label: r.name, value: r.count }))} /> : <p className="text-sm text-ink-400">{s ? "Nenhum resgate no período." : stats.error ? "Sem dados agora." : "Carregando…"}</p>}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-3xl bg-surface p-4 ring-1 ring-line">
              <p className="font-display text-2xl font-bold">{s ? num(s.near_reward_customers) : "—"}</p>
              <p className="text-sm text-ink-400">perto de um prêmio (até 2 selos)</p>
            </div>
            <div className="rounded-3xl bg-surface p-4 ring-1 ring-line">
              <p className="font-display text-2xl font-bold">{s ? num(s.inactive_customers) : "—"}</p>
              <p className="text-sm text-ink-400">sem visita no período</p>
            </div>
            <Link to="/restaurant/validar" className="col-span-2 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-brand-600 font-semibold text-white hover:bg-brand-700">
              <ScanLine className="h-5 w-5" /> Validar resgate
            </Link>
          </section>
        </div>
      </div>
    </Page>
  );
}
