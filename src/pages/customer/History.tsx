import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronRight, Gift, History as HistoryIcon, Star } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/auth/AuthProvider";
import { loadHistory } from "@/lib/customerData";
import { useLoad } from "@/lib/useLoad";
import { cn, plural } from "@/lib/format";
import { isGain, movementLabel } from "@/lib/movement";
import type { Movement } from "@/lib/types";
import { EmptyState, Page, Segmented, Sheet, Skeleton } from "@/components/ui";
import { ReviewPrompt } from "@/components/ReviewPrompt";
import { rpc, supabase } from "@/lib/supabase";
import { Photo } from "@/components/Photo";
import { Seal } from "@/components/Seal";

type Filter = "all" | "earn" | "redeem";

export default function History() {
  const { user } = useAuth();
  const [f, setF] = useState<Filter>("all");
  const { data, loading } = useLoad(() => loadHistory(user!.id), [user?.id]);
  // resgates confirmados nos últimos 7 dias ainda sem avaliação, e as avaliações já feitas (com a resposta da loja)
  const reviewable = useLoad(async () => {
    const [list, mine] = await Promise.all([
      rpc<{ redemption_id: string }[]>("my_reviewable_redemptions"),
      supabase.from("reward_reviews").select("redemption_id, rating, reply")
    ]);
    if (mine.error) throw mine.error;
    return {
      open: new Set(list.map((v) => v.redemption_id)),
      done: new Map((mine.data ?? []).map((r) => [r.redemption_id as string, r as { rating: number; reply: string | null }]))
    };
  }, [user?.id]);
  const [reviewing, setReviewing] = useState<Movement | null>(null);

  const groups = useMemo(() => {
    // bônus (aniversário, indicação, nível, desafio) conta como selo ganho no filtro
    const list = (data?.moves ?? []).filter((m) => f === "all" || (f === "earn" ? isGain(m) : m.kind === f));
    const out: { day: string; items: Movement[] }[] = [];
    for (const m of list) {
      const day = format(new Date(m.created_at), "EEEE, d 'de' MMMM", { locale: ptBR });
      const g = out[out.length - 1];
      if (g && g.day === day) g.items.push(m);
      else out.push({ day, items: [m] });
    }
    return out;
  }, [data, f]);

  const earned = (data?.moves ?? []).filter(isGain).reduce((a, m) => a + m.delta, 0);
  const spent = (data?.moves ?? []).filter((m) => m.kind === "redeem").length;

  return (
    <Page className="px-5 pt-8 safe-t">
      <h1 className="text-[28px] font-bold">Histórico</h1>
      <p className="mt-1 text-muted">{plural(earned, "selo ganho", "selos ganhos")} · {plural(spent, "recompensa resgatada", "recompensas resgatadas")}</p>

      {data?.open.length ? (
        <div className="mt-5 space-y-2">
          {data.open.map((r) => (
            <Link key={r.id} to={`/app/resgate/${r.id}`} className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-brand-500 px-4 text-navy shadow-glow">
              <Gift className="h-5 w-5" />
              <span className="flex-1 text-sm font-semibold">Resgate aberto: {r.reward_name} · {r.restaurants?.name}</span>
              <ChevronRight className="h-5 w-5" />
            </Link>
          ))}
        </div>
      ) : null}

      <div className="mt-5">
        <Segmented value={f} onChange={setF} options={[{ value: "all", label: "Tudo" }, { value: "earn", label: "Ganhos" }, { value: "redeem", label: "Resgates" }]} />
      </div>

      <div className="mt-5">
        {loading && !data ? (
          <div aria-busy="true" aria-label="Carregando histórico">
            {[3, 2].map((rows, g) => (
              <section key={g} className="mb-6">
                <Skeleton className="mb-2 h-4 w-28 rounded-lg" />
                <ul className="card divide-y divide-line overflow-hidden">
                  {Array.from({ length: rows }, (_, i) => (
                    <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                      <Skeleton className="h-11 w-11 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-4 w-2/5 rounded-lg" />
                        <Skeleton className="h-3.5 w-1/2 rounded-lg" />
                      </div>
                      <Skeleton className="h-6 w-8 rounded-lg" />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : groups.length === 0 ? (
          <EmptyState icon={<HistoryIcon />} title="Nada por aqui ainda" text="Seus selos ganhos e recompensas resgatadas aparecem aqui, com data e hora." />
        ) : (
          groups.map((g) => (
            <section key={g.day} className="mb-6">
              <h2 className="mb-2 text-sm font-semibold text-muted first-letter:uppercase">{g.day}</h2>
              <ul className="card divide-y divide-line overflow-hidden">
                {g.items.map((m, i) => (
                  <motion.li key={m.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }} className="flex items-center gap-3 px-4 py-3.5">
                    {/* resgate: foto da recompensa; selo: capa da loja. Sem foto, o selo Stamply */}
                    <div className="relative h-11 w-11 shrink-0">
                      <div className="h-11 w-11 overflow-hidden rounded-2xl">
                        {m.kind === "redeem" && !m.redemptions?.rewards?.image_url ? (
                          <Seal size={44} className="text-brand-500/15"><Gift className="h-5 w-5 text-accent" /></Seal>
                        ) : m.kind === "redeem" ? (
                          <Photo src={m.redemptions?.rewards?.image_url} alt={m.redemptions?.reward_name ?? "Recompensa"} color="#1F2A44"
                            className="h-full w-full object-cover" fallback={<Gift className="h-5 w-5" />} />
                        ) : !m.restaurants?.cover_url ? (
                          <Seal size={44} color="#FF7A00"><Star className="h-5 w-5 text-navy" fill="currentColor" /></Seal>
                        ) : (
                          <Photo src={m.restaurants?.cover_url} alt={m.restaurants?.name ?? "Loja"} color={m.restaurants?.brand_color ?? undefined}
                            className="h-full w-full object-cover" fallback={<Star className="h-5 w-5" fill="currentColor" />} />
                        )}
                      </div>
                      {m.kind === "redeem" && m.restaurants?.cover_url && (
                        <div className="absolute -bottom-1 -right-1 h-5 w-5 overflow-hidden rounded-md ring-2 ring-surface" title={m.restaurants?.name ?? "Loja"}>
                          <Photo src={m.restaurants?.cover_url} alt="" color={m.restaurants?.brand_color ?? undefined} className="h-full w-full object-cover" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{m.kind === "redeem" && m.redemptions?.reward_name ? m.redemptions.reward_name : m.restaurants?.name ?? "Loja"}</p>
                      <p className="truncate text-sm text-muted">
                        {m.kind === "redeem" ? `Resgatado em ${m.restaurants?.name ?? "loja"}` : movementLabel(m)}{m.kind === "birthday" ? " 🎂" : ""} · {format(new Date(m.created_at), "HH:mm")}
                      </p>
                      {m.redemption_id && reviewable.data?.done.get(m.redemption_id) && (() => {
                        const rv = reviewable.data!.done.get(m.redemption_id!)!;
                        return (
                          <div className="mt-1 text-sm">
                            <p className="text-amber-500" aria-label={`Sua nota: ${rv.rating} de 5`}>{"★".repeat(rv.rating)}<span className="text-muted/50">{"★".repeat(5 - rv.rating)}</span></p>
                            {rv.reply && <p className="mt-1 rounded-xl bg-subtle px-3 py-2 text-muted"><b>Resposta da loja:</b> {rv.reply}</p>}
                          </div>
                        );
                      })()}
                    </div>
                    {m.kind === "redeem" && m.redemption_id && reviewable.data?.open.has(m.redemption_id) && (
                      <button type="button" onClick={() => setReviewing(m)} className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700">
                        Avaliar
                      </button>
                    )}
                    <span className={cn("font-display text-lg font-bold tabular-nums", m.delta > 0 ? "text-accent" : "text-muted")}>
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </motion.li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <Sheet open={!!reviewing} onClose={() => setReviewing(null)} title="Avaliar resgate">
        {reviewing?.redemption_id && (
          <ReviewPrompt key={reviewing.id} tone="card" redemptionId={reviewing.redemption_id} rewardName={reviewing.redemptions?.reward_name ?? "prêmio"}
            onDone={() => reviewable.reload(true)} onSkip={() => setReviewing(null)} />
        )}
      </Sheet>
    </Page>
  );
}
