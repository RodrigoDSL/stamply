import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, CheckCircle2, Circle, Clock, Gift, QrCode, Repeat, ScanLine, Stamp, Star, Users, Zap } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loadNames, loadProgram, loadRewards, loadStats, WEEKDAYS } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { ago, change, dayLabel, num, pct } from "@/lib/format";
import type { Movement } from "@/lib/types";
import { Button, EmptyState, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { StatCard } from "@/components/StatCard";
import { Bars, HBars } from "@/components/Charts";

export default function Dashboard() {
  const { restaurant } = useAuth();
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const stats = useLoad(() => loadStats(Number(days)), [days]);
  const setup = useLoad(async () => {
    const [p, qr] = await Promise.all([
      loadProgram(restaurant!.id),
      supabase.from("sale_qr_codes").select("id", { count: "exact", head: true }).eq("restaurant_id", restaurant!.id)
    ]);
    if (qr.error) throw qr.error;
    const rw = p ? await loadRewards(p.id) : [];
    // o programa nasce no cadastro; conta como configurado depois de salvo ao menos uma vez
    const prog = p as (typeof p & { created_at?: string; updated_at?: string }) | null;
    const programSaved = !!prog && !!prog.updated_at && !!prog.created_at && prog.updated_at !== prog.created_at;
    return { programSaved, rewards: rw.filter((r) => r.is_active).length, qrs: qr.count ?? 0 };
  }, [restaurant?.id]);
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
        stats.reload(true);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id]);

  const s = stats.data;
  const steps = setup.data
    ? [
        { done: !!restaurant?.logo_url, t: "Envie a logo", to: "/restaurant/configuracoes" },
        { done: !!restaurant?.cover_url, t: "Envie a capa", to: "/restaurant/configuracoes" },
        { done: setup.data.programSaved, t: "Configure seu programa de selos", to: "/restaurant/recompensas" },
        { done: setup.data.rewards > 0, t: "Crie seu primeiro prêmio", to: "/restaurant/recompensas" },
        { done: setup.data.qrs > 0, t: "Gere seu QR de venda", to: "/restaurant/qr-venda" }
      ]
    : [];
  const doneCount = steps.filter((x) => x.done).length;
  const showSteps = steps.length > 0 && doneCount < steps.length;

  return (
    <Page>
      <PageHeader
        title="Início"
        subtitle={`${restaurant?.name} · visão geral`}
        actions={
          <>
            <Segmented value={days} onChange={setDays} options={[{ value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }, { value: "90", label: "90 dias" }]} />
            <Link to="/restaurant/qr-venda"><Button icon={<Zap className="h-5 w-5" />}>Gerar QR de venda</Button></Link>
          </>
        }
      />

      {showSteps && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 rounded-3xl bg-ink-800 p-6 text-white">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">Primeiros passos</h2>
              <p className="mt-1 text-white/70">Complete estes itens para deixar sua loja pronta para fidelizar.</p>
            </div>
            <p className="font-display text-lg font-bold text-brand-300">{doneCount} de {steps.length}</p>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Progresso da configuração"
            aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount}>
            <motion.div className="h-full rounded-full bg-brand-400" initial={{ width: 0 }} animate={{ width: `${(doneCount / steps.length) * 100}%` }} transition={{ duration: 0.6, ease: "easeOut" }} />
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map((x) => (
              <li key={x.t}>
                <Link to={x.to} className="flex min-h-[52px] items-center gap-3 rounded-2xl bg-white/10 px-4 font-medium hover:bg-white/15">
                  {x.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-400" /> : <Circle className="h-5 w-5 shrink-0 text-white/40" />}
                  <span className={x.done ? "text-white/60 line-through" : ""}>{x.t}</span>
                </Link>
              </li>
            ))}
          </ul>
        </motion.div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {!s ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[164px]" />)
        ) : (
          <>
            <StatCard index={0} tone="brand" icon={<Users className="h-5 w-5" />} label="Clientes ativos" value={num(s.active_customers)} delta={change(s.active_customers, s.active_customers_prev)} hint={`${num(s.new_customers)} novos no período`} />
            <StatCard index={1} icon={<Stamp className="h-5 w-5" />} label="Selos emitidos" value={num(s.stamps_issued)} delta={change(s.stamps_issued, s.stamps_issued_prev)} hint={`${num(s.visits)} visitas`} />
            <StatCard index={2} icon={<Gift className="h-5 w-5" />} label="Resgates" value={num(s.redemptions_confirmed)} hint={s.redemptions_pending ? `${s.redemptions_pending} aguardando no caixa` : `${num(s.stamps_redeemed)} selos usados`} />
            <StatCard index={3} tone="ink" icon={<Repeat className="h-5 w-5" />} label="Taxa de retorno" value={pct(s.return_rate)}
              delta={s.return_rate !== null && s.return_rate_prev !== null ? Math.round((s.return_rate - s.return_rate_prev) * 10) / 10 : null} deltaSuffix=" p.p."
              hint="Clientes com 2+ visitas no período" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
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
              ) : (
                <Skeleton className="h-[200px]" />
              )}
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-center gap-2"><Clock className="h-5 w-5 text-brand-500" /><h2 className="text-lg font-bold">Horários de movimento</h2></div>
            <p className="mt-1 text-sm text-ink-400">Visitas com selo por hora do dia e dia da semana ({s?.timezone ?? "horário local"}).</p>
            {s ? (
              s.visits === 0 ? (
                <p className="mt-6 text-sm text-ink-400">Sem visitas no período ainda.</p>
              ) : (
                <div className="mt-5 grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <Bars values={s.by_hour.slice(6)} labels={s.by_hour.slice(6).map((_, i) => `${i + 6}h`)} height={140} labelEvery={3} unit="visitas" />
                  <Bars values={s.by_weekday} labels={WEEKDAYS} height={140} unit="visitas" />
                </div>
              )
            ) : (
              <Skeleton className="mt-5 h-[160px]" />
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-brand-500" /><h2 className="text-lg font-bold">Atividade recente</h2></div>
              <Link to="/restaurant/clientes" className="text-sm font-semibold text-brand-600">Ver tudo</Link>
            </div>
            <div className="mt-4">
              {!feed.data ? (
                <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
              ) : feed.data.moves.length === 0 ? (
                <EmptyState icon={<QrCode />} title="Nenhuma atividade ainda" text="Gere um QR de venda depois do pagamento para o cliente ganhar selos." />
              ) : (
                <ul className="divide-y divide-dashed divide-ink-100">
                  {feed.data.moves.map((m, i) => (
                    <motion.li key={m.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center gap-3 py-3">
                      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${m.kind === "earn" ? "bg-brand-50 text-brand-600" : "bg-ink-800 text-white"}`}>
                        {m.kind === "earn" ? <Star className="h-4 w-4" fill="currentColor" /> : <Gift className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{feed.data!.names[m.customer_id] ?? "Cliente"}</p>
                        <p className="text-xs text-ink-400">{m.kind === "earn" ? `ganhou ${m.delta} selo${m.delta > 1 ? "s" : ""}` : `resgatou (${m.delta} selos)`} · {ago(m.created_at)}</p>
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
              {s?.top_rewards.length ? <HBars rows={s.top_rewards.map((r) => ({ label: r.name, value: r.count }))} /> : <p className="text-sm text-ink-400">Nenhum resgate no período.</p>}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-3xl bg-white p-4 ring-1 ring-ink-100">
              <p className="font-display text-2xl font-bold">{s ? num(s.near_reward_customers) : "—"}</p>
              <p className="text-sm text-ink-400">perto de um prêmio (até 2 selos)</p>
            </div>
            <div className="rounded-3xl bg-white p-4 ring-1 ring-ink-100">
              <p className="font-display text-2xl font-bold">{s ? num(s.inactive_customers) : "—"}</p>
              <p className="text-sm text-ink-400">sem visita no período</p>
            </div>
            <Link to="/restaurant/validar" className="col-span-2 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-ink-800 font-semibold text-white">
              <ScanLine className="h-5 w-5" /> Validar resgate
            </Link>
          </section>
        </div>
      </div>
    </Page>
  );
}
