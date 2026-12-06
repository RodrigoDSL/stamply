import { useMemo, useState } from "react";
import { Download, Gift, Mail, Phone, Search, Star, Users } from "lucide-react";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { downloadCsv } from "@/lib/csv";
import { ago, num, shortDate, when } from "@/lib/format";
import type { CustomerRow, Movement } from "@/lib/types";
import { useAuth } from "@/auth/AuthProvider";
import { TierBadge } from "@/components/TierBadge";
import { TIER_LABEL, type Tier } from "@/lib/tiers";
import { Badge, Button, EmptyState, Page, PageHeader, Sheet, Skeleton } from "@/components/ui";

type Sort = "recent" | "stamps" | "visits" | "name";

export default function Customers() {
  const { restaurant } = useAuth();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [tier, setTier] = useState<Tier | "">("");
  const tiersOn = Boolean(restaurant?.tiers_enabled);
  const [open, setOpen] = useState<CustomerRow | null>(null);
  const { data, loading } = useLoad(() => rpc<CustomerRow[]>("restaurant_customers"), []);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const rows = (data ?? []).filter((c) => !t || [c.full_name, c.email ?? "", c.phone ?? ""].some((v) => v.toLowerCase().includes(t)))
      .filter((c) => !tier || c.tier === tier);
    const by: Record<Sort, (a: CustomerRow, b: CustomerRow) => number> = {
      recent: (a, b) => (b.last_visit_at ?? "").localeCompare(a.last_visit_at ?? ""),
      stamps: (a, b) => b.balance - a.balance,
      visits: (a, b) => b.visits - a.visits,
      name: (a, b) => a.full_name.localeCompare(b.full_name)
    };
    return [...rows].sort(by[sort]);
  }, [data, q, sort, tier]);

  const exportCsv = () =>
    downloadCsv(
      `clientes-${restaurant?.slug ?? "stamply"}-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Nome", "E-mail", "Celular", "Aceita ofertas", "Saldo de selos", "Selos ganhos", "Selos usados", "Visitas", "Resgates", "Primeira visita", "Última visita"],
      list.map((c) => [c.full_name, c.email, c.phone, c.marketing_opt_in ? "Sim" : "Não", c.balance, c.lifetime_earned, c.lifetime_spent, c.visits, c.redemptions, shortDate(c.first_visit_at), shortDate(c.last_visit_at)])
    );

  return (
    <Page>
      <PageHeader
        title="Clientes"
        subtitle={data ? `${num(data.length)} clientes no seu programa` : undefined}
        actions={<Button variant="outline" icon={<Download className="h-5 w-5" />} onClick={exportCsv} disabled={!list.length}>Exportar CSV</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Buscar cliente</span>
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-300" />
          <input className="input pl-12" placeholder="Nome, e-mail ou celular" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Ordenar">
          <option value="recent">Visita mais recente</option>
          <option value="stamps">Mais selos</option>
          <option value="visits">Mais visitas</option>
          <option value="name">Nome (A–Z)</option>
        </select>
        {tiersOn && (
          <select className="input w-auto" value={tier} onChange={(e) => setTier(e.target.value as Tier | "")} aria-label="Filtrar por nível">
            <option value="">Todos os níveis</option>
            {(["gold", "silver", "bronze"] as Tier[]).map((x) => <option key={x} value={x}>{TIER_LABEL[x]}</option>)}
          </select>
        )}
      </div>

      <div className="card overflow-hidden">
        {loading && !data ? (
          <div className="overflow-x-auto" aria-busy="true" aria-label="Carregando clientes">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="text-left text-ink-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Cliente</th><th className="px-3 py-3 text-right font-semibold">Saldo</th><th className="px-3 py-3 text-right font-semibold">Visitas</th>
                  <th className="px-3 py-3 text-right font-semibold">Resgates</th><th className="px-3 py-3 font-semibold">Última visita</th><th className="px-5 py-3 font-semibold">Contato</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-t border-dashed border-ink-100">
                    <td className="space-y-1.5 px-5 py-3"><Skeleton className="h-5 w-36 rounded-lg" /><Skeleton className="h-3.5 w-24 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="ml-auto h-5 w-6 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="ml-auto h-5 w-6 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="ml-auto h-5 w-6 rounded-lg" /></td>
                    <td className="px-3 py-3"><Skeleton className="h-5 w-20 rounded-lg" /></td>
                    <td className="px-5 py-3"><Skeleton className="h-6 w-28 rounded-full" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : list.length === 0 ? (
          <div className="p-5"><EmptyState icon={<Users />} title={q ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"} text="Clientes aparecem aqui depois de escanear o primeiro QR de venda." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="text-left text-ink-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Cliente</th><th className="px-3 py-3 text-right font-semibold">Saldo</th><th className="px-3 py-3 text-right font-semibold">Visitas</th>
                  <th className="px-3 py-3 text-right font-semibold">Resgates</th><th className="px-3 py-3 font-semibold">Última visita</th><th className="px-5 py-3 font-semibold">Contato</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.customer_id} onClick={() => setOpen(c)} className="cursor-pointer border-t border-dashed border-ink-100 hover:bg-brand-50/40">
                    <td className="px-5 py-3"><p className="flex items-center gap-2 font-semibold">{c.full_name}{tiersOn && c.tier && <TierBadge tier={c.tier} />}</p><p className="text-xs text-ink-400">desde {shortDate(c.first_visit_at)}</p></td>
                    <td className="px-3 py-3 text-right font-display font-bold tabular-nums text-brand-600">{c.balance}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.visits}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{c.redemptions}</td>
                    <td className="whitespace-nowrap px-3 py-3">{ago(c.last_visit_at)}</td>
                    <td className="px-5 py-3">{c.marketing_opt_in ? <Badge tone="ok">Aceita ofertas</Badge> : <Badge>Sem consentimento</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-ink-400">E-mail e celular só aparecem para clientes que aceitaram receber ofertas (LGPD).</p>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.full_name} wide>
        {open && <CustomerDetail c={open} restaurantId={restaurant!.id} />}
      </Sheet>
    </Page>
  );
}

function CustomerDetail({ c, restaurantId }: { c: CustomerRow; restaurantId: string }) {
  const { data, loading } = useLoad(async () => {
    const { data, error } = await supabase.from("stamp_movements").select("*").eq("customer_id", c.customer_id).eq("restaurant_id", restaurantId).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return (data ?? []) as Movement[];
  }, [c.customer_id]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { l: "Saldo", v: c.balance },
          { l: "Selos ganhos", v: c.lifetime_earned },
          { l: "Visitas", v: c.visits },
          { l: "Resgates", v: c.redemptions }
        ].map((x) => (
          <div key={x.l} className="rounded-2xl bg-ink-50 p-3">
            <p className="font-display text-2xl font-bold">{num(x.v)}</p>
            <p className="text-xs text-ink-400">{x.l}</p>
          </div>
        ))}
      </div>
      {(c.email || c.phone) && (
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {c.phone && <a className="chip bg-ink-100 py-2 text-ink-700" href={`https://wa.me/55${c.phone.replace(/\D/g, "").replace(/^55/, "")}`} target="_blank" rel="noreferrer"><Phone className="h-4 w-4" /> {c.phone}</a>}
          {c.email && <a className="chip bg-ink-100 py-2 text-ink-700" href={`mailto:${c.email}`}><Mail className="h-4 w-4" /> {c.email}</a>}
        </div>
      )}
      <h3 className="mt-6 font-bold">Histórico</h3>
      {loading ? (
        <ul className="mt-2 divide-y divide-dashed divide-ink-100" aria-busy="true" aria-label="Carregando histórico">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <Skeleton className="h-9 w-9 rounded-xl" />
              <Skeleton className="h-4 flex-1 rounded-lg" />
              <Skeleton className="h-5 w-8 rounded-lg" />
              <Skeleton className="h-3.5 w-16 rounded-lg" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="mt-2 divide-y divide-dashed divide-ink-100">
          {(data ?? []).map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <span className={`grid h-9 w-9 place-items-center rounded-xl ${m.kind !== "redeem" ? "bg-brand-50 text-brand-600" : "bg-ink-800 text-white"}`}>
                {m.kind !== "redeem" ? <Star className="h-4 w-4" fill="currentColor" /> : <Gift className="h-4 w-4" />}
              </span>
              <span className="flex-1 text-sm">{m.kind === "birthday" ? "Aniversário" : m.kind === "redeem" ? "Resgate" : "Selos ganhos"} · {when(m.created_at)}</span>
              <span className={`font-display font-bold ${m.delta > 0 ? "text-brand-600" : "text-ink-500"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</span>
              <span className="w-16 text-right text-xs text-ink-400">saldo {m.balance_after}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
