import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Gift, ReceiptText, Search, Star } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { loadNames } from "@/lib/restaurantData";
import { plural, when } from "@/lib/format";
import { isGain, movementLabel } from "@/lib/movement";
import type { Movement, Redemption, RedemptionStatus } from "@/lib/types";
import { Badge, EmptyState, LoadError, Page, PageHeader, Segmented, Sheet, Skeleton } from "@/components/ui";

const ST: Record<RedemptionStatus, { t: string; tone: "ok" | "brand" | "neutral" | "error" }> = {
  confirmed: { t: "Confirmado", tone: "ok" },
  pending: { t: "Aguardando", tone: "brand" },
  expired: { t: "Expirado", tone: "neutral" },
  cancelled: { t: "Cancelado", tone: "error" }
};

type F = "all" | RedemptionStatus;

export default function Redemptions() {
  const { restaurant } = useAuth();
  const [f, setF] = useState<F>("confirmed");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Redemption | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const { data, error } = await supabase.from("redemptions").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    const rows = (data ?? []) as Redemption[];
    return { rows, names: await loadNames(rows.map((r) => r.customer_id)) };
  }, [restaurant?.id]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.rows ?? [])
      .map((r) => ({ ...r, status: (r.status === "pending" && new Date(r.expires_at) <= new Date() ? "expired" : r.status) as RedemptionStatus }))
      .filter((r) => f === "all" || r.status === f)
      .filter((r) => !t || [r.reward_name, r.code, data?.names[r.customer_id] ?? ""].some((v) => v.toLowerCase().includes(t)));
  }, [data, f, q]);

  const confirmedCount = (data?.rows ?? []).filter((r) => r.status === "confirmed").length;
  const stampsUsed = (data?.rows ?? []).filter((r) => r.status === "confirmed").reduce((a, r) => a + r.stamps_cost, 0);

  return (
    <Page>
      <PageHeader title="Resgates" subtitle={data && `${plural(confirmedCount, "resgate confirmado", "resgates confirmados")} · ${plural(stampsUsed, "selo usado", "selos usados")}`} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<F> value={f} onChange={setF} options={[
          { value: "confirmed", label: "Confirmados" }, { value: "pending", label: "Aguardando" },
          { value: "expired", label: "Expirados" }, { value: "cancelled", label: "Cancelados" }, { value: "all", label: "Todos" }
        ]} />
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Buscar</span>
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-300" />
          <input className="input pl-12" placeholder="Cliente, recompensa ou código" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="card overflow-hidden">
        {loading && !data ? (
          <div className="overflow-x-auto" aria-busy="true" aria-label="Carregando resgates">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-ink-400">
                <tr><th className="px-5 py-3 font-semibold">Data</th><th className="px-3 py-3 font-semibold">Cliente</th><th className="px-3 py-3 font-semibold">Recompensa</th><th className="px-3 py-3 text-right font-semibold">Selos</th><th className="px-3 py-3 font-semibold">Código</th><th className="px-5 py-3 font-semibold">Status</th></tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-t border-dashed border-ink-100">
                    <td className="px-5 py-3"><Skeleton className="h-5 w-32 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-28 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-32 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="ml-auto h-5 w-6 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-16 rounded-lg" /></td>
                    <td className="px-5 py-3"><Skeleton className="h-6 w-20 rounded-full" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : error && !data ? (
          <div className="p-5"><LoadError onRetry={() => reload()} /></div>
        ) : list.length === 0 ? (
          <div className="p-5"><EmptyState icon={<ReceiptText />} title="Nenhum resgate aqui" text="Quando clientes trocarem selos por recompensas, eles aparecem nesta lista." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-ink-400">
                <tr><th className="px-5 py-3 font-semibold">Data</th><th className="px-3 py-3 font-semibold">Cliente</th><th className="px-3 py-3 font-semibold">Recompensa</th><th className="px-3 py-3 text-right font-semibold">Selos</th><th className="px-3 py-3 font-semibold">Código</th><th className="px-5 py-3 font-semibold">Status</th></tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} onClick={() => setOpen(r)} className="cursor-pointer border-t border-dashed border-ink-100 hover:bg-brand-50/40">
                    <td className="whitespace-nowrap px-5 py-3">{when(r.confirmed_at ?? r.created_at)}</td>
                    <td className="px-3 py-3 font-medium">{data?.names[r.customer_id] ?? "Cliente"}</td>
                    <td className="px-3 py-3">{r.reward_name}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{r.stamps_cost}</td>
                    <td className="px-3 py-3 font-mono">{r.code}</td>
                    <td className="px-5 py-3"><Badge tone={ST[r.status].tone}>{ST[r.status].t}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Detalhes do resgate" wide>
        {open && <Detail r={open} name={data?.names[open.customer_id] ?? "Cliente"} />}
      </Sheet>
    </Page>
  );
}

/** Movimentações ligadas ao resgate: o débito e os selos que formaram o saldo usado. */
function Detail({ r, name }: { r: Redemption; name: string }) {
  const { data, loading } = useLoad(async () => {
    const until = r.confirmed_at ?? r.created_at;
    const { data, error } = await supabase
      .from("stamp_movements").select("*").eq("customer_id", r.customer_id).eq("program_id", r.program_id)
      .lte("created_at", until).order("created_at", { ascending: false }).limit(60);
    if (error) throw error;
    const all = (data ?? []) as Movement[];
    const own = all.filter((m) => m.redemption_id === r.id);
    // selos ganhos desde o resgate anterior: o "ciclo" que pagou esta recompensa
    const cycle: Movement[] = [];
    for (const m of all) {
      if (m.redemption_id === r.id) continue;
      if (m.kind === "redeem") break;
      if (isGain(m)) cycle.push(m);
    }
    return { own, cycle };
  }, [r.id]);

  return (
    <div>
      <div className="coupon-edge bg-brand-50 px-5 py-5">
        <div className="flex items-center gap-3">
          <Gift className="h-8 w-8 text-brand-500" />
          <div>
            <p className="font-display text-xl font-bold">{r.reward_name}</p>
            <p className="text-ink-500">{name} · {plural(r.stamps_cost, "selo", "selos")} · código <span className="font-mono font-semibold">{r.code}</span></p>
          </div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl bg-ink-50 p-3"><dt className="text-ink-400">Pedido em</dt><dd className="font-semibold">{when(r.created_at)}</dd></div>
        <div className="rounded-2xl bg-ink-50 p-3"><dt className="text-ink-400">Confirmado em</dt><dd className="font-semibold">{when(r.confirmed_at)}</dd></div>
      </dl>

      <h3 className="mt-6 font-bold">Movimentações ligadas</h3>
      {loading ? (
        <ol className="mt-3 space-y-3 border-l-2 border-dashed border-ink-100 pl-5" aria-busy="true" aria-label="Carregando movimentações">
          {[0, 1, 2].map((i) => (
            <li key={i} className="space-y-1.5"><Skeleton className="h-5 w-48 rounded-lg" /><Skeleton className="h-4 w-36 rounded-lg" /></li>
          ))}
        </ol>
      ) : (
        <ol className="relative mt-3 space-y-3 border-l-2 border-dashed border-ink-100 pl-5">
          {data?.own.map((m) => (
            <motion.li key={m.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="relative">
              <span className="absolute -left-[31px] top-1 grid h-5 w-5 place-items-center rounded-full bg-ink-800 text-white"><Gift className="h-3 w-3" /></span>
              <p className="font-semibold">Débito do resgate: {plural(Math.abs(m.delta), "selo", "selos")}</p>
              <p className="text-sm text-ink-400">{when(m.created_at)} · saldo ficou em {m.balance_after}</p>
            </motion.li>
          ))}
          {data?.cycle.map((m, i) => (
            <motion.li key={m.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
              <span className="absolute -left-[31px] top-1 grid h-5 w-5 place-items-center rounded-full bg-brand-500 text-white"><Star className="h-3 w-3" fill="currentColor" /></span>
              <p className="font-semibold">{movementLabel(m)}: +{m.delta}</p>
              <p className="text-sm text-ink-400">{when(m.created_at)} · saldo {m.balance_after}</p>
            </motion.li>
          ))}
          {data && data.own.length === 0 && data.cycle.length === 0 && <li className="text-sm text-ink-400">Nenhuma movimentação: o resgate não foi confirmado.</li>}
        </ol>
      )}
    </div>
  );
}
