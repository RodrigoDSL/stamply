import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { cn, dayLabel, plural } from "@/lib/format";
import { byPerson, type ActivityRow } from "@/lib/counter";
import { CounterPeopleSection } from "@/components/CounterPeopleSection";
import { StaffSection } from "@/components/StaffSection";
import { CargosSection } from "@/components/CargosSection";
import { Badge, EmptyState, LoadError, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";

/** Quem trabalha na loja e o que cada um fez. O gerente vê a atividade; só o dono mexe nas pessoas. */
export default function Team() {
  const { restaurant, role } = useAuth();
  return (
    <Page>
      <PageHeader title="Equipe" subtitle={`Quem trabalha em ${restaurant?.name ?? "sua loja"} e o que cada pessoa fez.`} />
      <div className="space-y-6">
        {role === "restaurant" && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <CounterPeopleSection />
            <StaffSection />
          </div>
        )}
        {role === "restaurant" && <CargosSection />}
        <Activity />
      </div>
    </Page>
  );
}

function Activity() {
  const { restaurant } = useAuth();
  const [days, setDays] = useState<"1" | "7" | "30">("7");
  const [open, setOpen] = useState<string | null>(null);
  const { data, loading, error, reload } = useLoad(() => rpc<ActivityRow[]>("team_activity", { p_days: Number(days) }), [days, restaurant?.id]);
  const people = byPerson(data ?? []);
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Atividade por pessoa</h2>
        <Segmented value={days} onChange={setDays} options={[{ value: "1", label: "Hoje" }, { value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }]} />
      </div>
      <div className="mt-4">
        {loading && !data ? <Skeleton className="h-32" /> : error && !data ? <LoadError onRetry={() => reload()} /> : !people.length ? (
          <EmptyState icon={<Users />} title="Nada neste período" text="Os selos dados e os resgates entregues aparecem aqui, com o nome de quem fez." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {people.map((p) => {
              const on = open === p.key;
              return (
                <li key={p.key}>
                  <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.key)} className="flex min-h-[64px] w-full items-center gap-3 py-2 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      <span className="block text-sm text-ink-500">{plural(p.stamps, "selo", "selos")} em {plural(p.sales, "venda", "vendas")}, {plural(p.rewards, "resgate", "resgates")}</span>
                    </span>
                    {p.alerts > 0 && <Badge tone="warn">{plural(p.alerts, "alerta", "alertas")}</Badge>}
                    <ChevronDown className={cn("h-5 w-5 shrink-0 text-ink-400 transition-transform", on && "rotate-180")} />
                  </button>
                  {on && (
                    <div className="mb-4 rounded-2xl bg-ink-50 p-4 text-sm">
                      <table className="w-full">
                        <thead className="text-left text-ink-500"><tr><th className="pb-2 font-semibold">Dia</th><th className="pb-2 text-right font-semibold">Selos</th><th className="pb-2 text-right font-semibold">Vendas</th><th className="pb-2 text-right font-semibold">Resgates</th></tr></thead>
                        <tbody className="tabular-nums">
                          {p.days.map((d) => <tr key={d.day}><td className="py-1">{dayLabel(d.day)}</td><td className="text-right">{d.stamps}</td><td className="text-right">{d.sales}</td><td className="text-right">{d.rewards}</td></tr>)}
                        </tbody>
                      </table>
                      {p.alerts > 0 && <Link to="/restaurant/seguranca" className="mt-3 inline-flex min-h-[44px] items-center font-semibold text-accent">Ver alertas em Segurança</Link>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
