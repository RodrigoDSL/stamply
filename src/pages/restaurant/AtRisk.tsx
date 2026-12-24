import { Link } from "react-router-dom";
import { HeartPulse, Megaphone } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { brl, num } from "@/lib/format";
import { daysLate, rhythm, RFM, RFM_ORDER, type RiskPanel } from "@/lib/insights";
import { Badge, EmptyState, Page, PageHeader, Skeleton } from "@/components/ui";

/** Clientes que fugiram do próprio ritmo de visita, com o valor que está em jogo. */
export default function AtRisk() {
  const { data, loading, error } = useLoad(() => rpc<RiskPanel>("customers_at_risk", { p_limit: 300 }), []);
  const rows = data?.customers ?? [];
  const atRisk = data?.summary.em_risco ?? 0;

  return (
    <Page>
      <PageHeader
        title="Clientes em risco"
        subtitle="Cada cliente tem o próprio ritmo. Aqui aparece quem passou muito do intervalo de sempre."
        actions={atRisk > 0 ? (
          <Link to="/restaurant/campanhas?publico=at_risk" className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-brand-500 px-5 font-semibold text-white">
            <Megaphone className="h-5 w-5" /> Chamar de volta ({num(atRisk)})
          </Link>
        ) : undefined}
      />

      <section aria-label="Resumo" className="mb-5 grid gap-3 sm:grid-cols-5">
        {RFM_ORDER.map((s) => (
          <div key={s} className="card p-4" title={RFM[s].hint}>
            <p className="text-sm text-ink-400">{RFM[s].label}</p>
            {loading && !data ? <Skeleton className="mt-1 h-8 w-12 rounded-lg" /> : <p className="font-display text-3xl font-bold">{num(data?.summary[s] ?? 0)}</p>}
            <p className="text-xs text-ink-400">{RFM[s].hint}</p>
          </div>
        ))}
      </section>

      {data && data.value_at_risk > 0 && (
        <p className="mb-4 rounded-2xl bg-amber-500/10 p-4 text-sm">
          Os clientes em risco gastaram <strong>{brl(data.value_at_risk)}</strong> nos últimos 6 meses (pelos valores informados no QR).
        </p>
      )}

      <div className="card overflow-hidden">
        {error ? (
          <p className="p-5 text-sm text-red-600">Não foi possível carregar. Tente de novo.</p>
        ) : loading && !data ? (
          <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}</div>
        ) : rows.length === 0 ? (
          <div className="p-5"><EmptyState icon={<HeartPulse />} title="Ninguém em risco" text="Seus clientes estão voltando no ritmo de sempre." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-ink-400">
                <tr>
                  <th className="px-5 py-3 font-semibold">Cliente</th>
                  <th className="px-3 py-3 font-semibold">Ritmo</th>
                  <th className="px-3 py-3 text-right font-semibold">Última visita</th>
                  <th className="px-3 py-3 text-right font-semibold">Gasto (6 meses)</th>
                  <th className="px-3 py-3 text-right font-semibold">Selos</th>
                  <th className="px-5 py-3 font-semibold">Risco</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.customer_id} className="border-t border-dashed border-ink-100">
                    <td className="px-5 py-3"><p className="font-semibold">{r.full_name}</p><Badge tone={RFM[r.segment].tone}>{RFM[r.segment].label}</Badge></td>
                    <td className="px-3 py-3 text-ink-500">{rhythm(r)}{daysLate(r) > 0 && <span className="block text-xs text-amber-600">{num(daysLate(r))} dias além do esperado</span>}</td>
                    <td className="px-3 py-3 text-right">há {num(r.recency_days)} dias</td>
                    <td className="px-3 py-3 text-right">{brl(r.spend)}</td>
                    <td className="px-3 py-3 text-right">{num(r.balance)}</td>
                    <td className="px-5 py-3">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-ink-100" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.risk_score} aria-label="Risco">
                        <div className={r.risk_score >= 80 ? "h-full bg-red-500" : "h-full bg-amber-500"} style={{ width: `${r.risk_score}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Page>
  );
}
