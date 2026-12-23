import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Activity, Banknote, Search, Stamp, Store, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { usePartnerArea } from "@/lib/area";
import { ago, num } from "@/lib/format";
import { brl, storeBilling, storeHealth, type AdminStore, type Billing, type Health } from "@/lib/adminView";
import { FullScreenLoader, Skeleton } from "@/components/ui";

type Overview = {
  totals: { stores: number; customers: number; active_subs: number; trialing: number; mrr_cents: number; stamps_30d: number; redemptions_30d: number; new_customers_30d: number };
  stores: AdminStore[];
};

const HEALTH: Record<Health, string> = { ativa: "bg-emerald-50 text-emerald-700", nova: "bg-sky-50 text-sky-700", parada: "bg-amber-50 text-amber-800", inativa: "bg-ink-100 text-ink-600" };
const BILL: Record<Billing, string> = { pagante: "bg-emerald-50 text-emerald-700", teste: "bg-brand-50 text-brand-700", vencida: "bg-red-50 text-red-700", cancelada: "bg-ink-100 text-ink-600", "sem plano": "bg-ink-100 text-ink-600" };

/** Painel do dono da plataforma: o negócio inteiro num lugar só. */
export default function AdminPanel() {
  usePartnerArea();
  const { user, loading } = useAuth();
  const allowed = useLoad(() => (user ? rpc<boolean>("is_platform_admin") : Promise.resolve(false)), [user?.id]);
  const data = useLoad(() => (allowed.data ? rpc<Overview>("admin_overview") : Promise.resolve(null)), [allowed.data]);
  const [q, setQ] = useState("");
  const [health, setHealth] = useState<Health | "">("");
  const [bill, setBill] = useState<Billing | "">("");
  const now = useMemo(() => new Date(), []);

  const rows = useMemo(() => (data.data?.stores ?? [])
    .map((s) => ({ ...s, health: storeHealth(s, now), billing: storeBilling(s, now) }))
    .filter((s) => (!health || s.health === health) && (!bill || s.billing === bill)
      && (!q || `${s.name} ${s.city ?? ""} ${s.slug}`.toLowerCase().includes(q.toLowerCase()))), [data.data, q, health, bill, now]);

  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/restaurant/login?next=/admin" replace />;
  if (allowed.loading) return <FullScreenLoader />;
  if (!allowed.data) {
    return (
      <div className="grid min-h-[100svh] place-items-center bg-canvas p-6 text-center">
        <div>
          <h1 className="text-2xl font-bold">Sem acesso</h1>
          <p className="mt-2 text-muted">Este painel é só para a equipe do Stamply.</p>
          <Link to="/" className="mt-6 inline-block font-semibold text-accent">Voltar ao início</Link>
        </div>
      </div>
    );
  }

  const t = data.data?.totals;
  const kpis = t ? [
    { icon: Banknote, label: "Receita mensal (MRR)", value: brl(t.mrr_cents), hint: `${num(t.active_subs)} assinaturas pagas` },
    { icon: Store, label: "Lojas", value: num(t.stores), hint: `${num(t.trialing)} em teste grátis` },
    { icon: Users, label: "Clientes", value: num(t.customers), hint: `${num(t.new_customers_30d)} novos em 30 dias` },
    { icon: Stamp, label: "Selos em 30 dias", value: num(t.stamps_30d), hint: `${num(t.redemptions_30d)} prêmios resgatados` }
  ] : [];
  const stopped = rows.filter((s) => s.health === "parada").length;

  return (
    <div className="min-h-[100svh] bg-canvas">
      <header className="bg-ink-950 text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <span className="inline-flex items-center gap-2.5">
            <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
            <span className="font-display text-lg font-extrabold">Stamply</span>
            <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-300">Plataforma</span>
          </span>
          <Link to="/status" className="inline-flex items-center gap-2 text-sm text-ink-300 hover:text-white"><Activity className="h-4 w-4" /> Status</Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8">
        <h1 className="text-[26px] font-bold">Visão da plataforma</h1>
        <p className="mt-1 text-muted">Números de todas as lojas. Dados de clientes não aparecem aqui.</p>

        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {!t ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[120px]" />) : kpis.map((k) => (
            <div key={k.label} className="rounded-xl border border-line bg-surface p-5">
              <div className="flex items-center gap-2 text-muted"><k.icon className="h-4 w-4" /><p className="text-[13px] font-semibold">{k.label}</p></div>
              <p className="mt-2 font-display text-[28px] font-bold tabular-nums">{k.value}</p>
              <p className="mt-1 text-xs text-muted">{k.hint}</p>
            </div>
          ))}
        </div>

        <section className="mt-8 rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <h2 className="mr-auto text-lg font-bold">Lojas {stopped > 0 && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">{stopped} paradas</span>}</h2>
            <label className="relative">
              <span className="sr-only">Buscar loja</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input className="input min-h-[40px] w-56 pl-9 text-sm" placeholder="Buscar loja ou cidade" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <select aria-label="Saúde" className="input min-h-[40px] w-auto text-sm" value={health} onChange={(e) => setHealth(e.target.value as Health | "")}>
              <option value="">Toda saúde</option><option value="ativa">Ativas</option><option value="parada">Paradas (14+ dias)</option><option value="nova">Novas</option><option value="inativa">Inativas</option>
            </select>
            <select aria-label="Cobrança" className="input min-h-[40px] w-auto text-sm" value={bill} onChange={(e) => setBill(e.target.value as Billing | "")}>
              <option value="">Toda cobrança</option><option value="pagante">Pagantes</option><option value="teste">Em teste</option><option value="vencida">Vencidas</option><option value="cancelada">Canceladas</option><option value="sem plano">Sem plano</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="text-left">
                  {["Loja", "Plano", "Cobrança", "Saúde", "Último selo", "Selos 30d", "Clientes", "Desde"].map((h) => (
                    <th key={h} className="bg-subtle px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.loading && <tr><td colSpan={8} className="p-4"><Skeleton className="h-24" /></td></tr>}
                {!data.loading && rows.length === 0 && <tr><td colSpan={8} className="p-8 text-center text-muted">Nenhuma loja com esses filtros.</td></tr>}
                {rows.map((s) => (
                  <tr key={s.id} className="hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-xs text-muted">{[s.category, s.city].filter(Boolean).join(" · ") || s.slug}</p>
                    </td>
                    <td className="px-4 py-3 capitalize">{s.plan ?? "—"}</td>
                    <td className="px-4 py-3"><span className={`chip ${BILL[s.billing]}`}>{s.billing}</span></td>
                    <td className="px-4 py-3"><span className={`chip ${HEALTH[s.health]}`}>{s.health}</span></td>
                    <td className="px-4 py-3 text-muted">{s.last_stamp_at ? ago(s.last_stamp_at) : "nunca"}</td>
                    <td className="px-4 py-3 tabular-nums">{num(s.stamps_30d)}</td>
                    <td className="px-4 py-3 tabular-nums">{num(s.customers)}</td>
                    <td className="px-4 py-3 text-muted">{new Date(s.created_at).toLocaleDateString("pt-BR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="mt-4 text-xs text-muted">"Parada" = sem selo há mais de 14 dias: bom momento para falar com a loja.</p>
      </main>
    </div>
  );
}
