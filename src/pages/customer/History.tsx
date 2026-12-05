import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronRight, Gift, History as HistoryIcon, Star } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { cn, plural } from "@/lib/format";
import type { Movement, Redemption } from "@/lib/types";
import { EmptyState, Page, Segmented, Skeleton } from "@/components/ui";

type Filter = "all" | "earn" | "redeem";

export default function History() {
  const { user } = useAuth();
  const [f, setF] = useState<Filter>("all");
  const { data, loading } = useLoad(async () => {
    const [m, r] = await Promise.all([
      supabase.from("stamp_movements").select("*, restaurants(name, brand_color, slug)").eq("customer_id", user!.id).order("created_at", { ascending: false }).limit(300),
      supabase.from("redemptions").select("*, restaurants(name, brand_color, slug)").eq("customer_id", user!.id).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
    ]);
    if (m.error) throw m.error;
    return { moves: (m.data ?? []) as Movement[], open: (r.data ?? []) as Redemption[] };
  }, [user?.id]);

  const groups = useMemo(() => {
    const list = (data?.moves ?? []).filter((m) => f === "all" || m.kind === f);
    const out: { day: string; items: Movement[] }[] = [];
    for (const m of list) {
      const day = format(new Date(m.created_at), "EEEE, d 'de' MMMM", { locale: ptBR });
      const g = out[out.length - 1];
      if (g && g.day === day) g.items.push(m);
      else out.push({ day, items: [m] });
    }
    return out;
  }, [data, f]);

  const earned = (data?.moves ?? []).filter((m) => m.kind === "earn").reduce((a, m) => a + m.delta, 0);
  const spent = (data?.moves ?? []).filter((m) => m.kind === "redeem").length;

  return (
    <Page className="px-5 pt-8 safe-t">
      <h1 className="text-[28px] font-bold">Histórico</h1>
      <p className="mt-1 text-ink-400">{plural(earned, "selo ganho", "selos ganhos")} · {plural(spent, "recompensa resgatada", "recompensas resgatadas")}</p>

      {data?.open.length ? (
        <div className="mt-5 space-y-2">
          {data.open.map((r) => (
            <Link key={r.id} to={`/app/resgate/${r.id}`} className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-brand-500 px-4 text-white shadow-glow">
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
                <ul className="card divide-y divide-dashed divide-ink-100 overflow-hidden">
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
              <h2 className="mb-2 text-sm font-semibold capitalize text-ink-400">{g.day}</h2>
              <ul className="card divide-y divide-dashed divide-ink-100 overflow-hidden">
                {g.items.map((m, i) => (
                  <motion.li key={m.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 10) * 0.03 }} className="flex items-center gap-3 px-4 py-3.5">
                    <div className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", m.kind === "earn" ? "bg-brand-50 text-brand-600" : "bg-ink-800 text-white")}>
                      {m.kind === "earn" ? <Star className="h-5 w-5" fill="currentColor" /> : <Gift className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{m.restaurants?.name ?? "Loja"}</p>
                      <p className="text-sm text-ink-400">{m.kind === "earn" ? "Selos ganhos" : "Recompensa resgatada"} · {format(new Date(m.created_at), "HH:mm")}</p>
                    </div>
                    <span className={cn("font-display text-lg font-bold tabular-nums", m.delta > 0 ? "text-brand-600" : "text-ink-500")}>
                      {m.delta > 0 ? `+${m.delta}` : m.delta}
                    </span>
                  </motion.li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </Page>
  );
}
