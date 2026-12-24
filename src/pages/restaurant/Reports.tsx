import { useMemo, useState } from "react";
import { UnitsReport } from "@/components/UnitsReport";
import { CalendarRange, Download, Gift, Printer, Receipt, Stamp, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useLoad } from "@/lib/useLoad";
import { rpc } from "@/lib/supabase";
import { brl, num, plural } from "@/lib/format";
import { CHANNELS } from "@/lib/config";
import { downloadCsv } from "@/lib/csv";
import { buildReport, dailyCsv, lastDays } from "@/lib/report";
import { loadReportInput } from "@/lib/reportData";
import { addDays, dayIn, storeMidnight } from "@/lib/storeTime";
import { Button, LoadError, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { StatCard } from "@/components/StatCard";
import { Bars, HBars } from "@/components/Charts";

type Preset = "7" | "30" | "90" | "custom";
const br = (d: string) => d.split("-").reverse().join("/");

export default function Reports() {
  const { restaurant } = useAuth();
  const tz = restaurant?.timezone || "America/Sao_Paulo";
  const [preset, setPreset] = useState<Preset>("30");
  const [custom, setCustom] = useState(() => lastDays(30, new Date(), tz));
  const range = preset === "custom" ? custom : lastDays(Number(preset), new Date(), tz);
  const validRange = !!range.from && !!range.to && range.from <= range.to;

  const data = useLoad(
    () => (validRange ? loadReportInput(restaurant!.id, range.from, range.to, tz) : Promise.resolve(null)),
    [restaurant?.id, range.from, range.to, tz]
  );
  const referred = useLoad(
    () => validRange
      ? rpc<number>("referral_stats", { p_from: storeMidnight(range.from, tz).toISOString(), p_to: storeMidnight(addDays(range.to, 1), tz).toISOString() }).catch(() => 0)
      : Promise.resolve(0),
    [restaurant?.id, range.from, range.to, tz]
  );
  const report = useMemo(() => (data.data ? buildReport(data.data, range.from, range.to, tz) : null), [data.data, range.from, range.to, tz]);

  const exportCsv = () => {
    if (!report) return;
    const c = dailyCsv(report);
    downloadCsv(`stamply-relatorio-${report.from}-a-${report.to}.csv`, c.headers, c.rows);
  };

  const t = report?.totals;
  const labelEvery = report ? Math.max(1, Math.ceil(report.days.length / 10)) : 1;

  return (
    <Page>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .report-print, .report-print * { visibility: visible !important; }
        .report-print { position: absolute; inset: 0 auto auto 0; width: 100%; }
        .no-print { display: none !important; }
        .report-print .card { break-inside: avoid; box-shadow: none !important; border: 1px solid #E3E7EF; }
      }`}</style>
      <div className="no-print">
        <PageHeader title="Relatórios" subtitle="Visitas, selos, vendas, resgates e campanhas do período. Exporte em CSV ou salve em PDF."
          actions={
            <div className="flex gap-2">
              <Button variant="ghost" icon={<Download className="h-5 w-5" />} onClick={exportCsv} disabled={!report}>CSV</Button>
              <Button icon={<Printer className="h-5 w-5" />} onClick={() => window.print()} disabled={!report}>PDF</Button>
            </div>
          } />
        <div className="card mb-6 flex flex-wrap items-end gap-4 p-4">
          <Segmented value={preset} onChange={(v) => setPreset(v as Preset)}
            options={[{ value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }, { value: "90", label: "90 dias" }, { value: "custom", label: "Escolher" }]} />
          {preset === "custom" && (
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">De<input type="date" className="input mt-1" value={custom.from} max={custom.to} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} /></label>
              <label className="text-sm">Até<input type="date" className="input mt-1" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} /></label>
            </div>
          )}
          {!validRange && <p className="text-sm text-red-600">Escolha as duas datas, com a inicial antes da final.</p>}
        </div>
      </div>

      <div className="report-print space-y-6">
        {validRange && <UnitsReport from={range.from} to={range.to} tz={tz} />}
        <div>
          <h2 className="text-xl font-bold">{restaurant?.name}</h2>
          <p className="flex items-center gap-2 text-sm text-ink-500"><CalendarRange className="h-4 w-4" /> {br(range.from)} a {br(range.to)}</p>
        </div>

        {data.error ? (
          <LoadError onRetry={() => data.reload()} />
        ) : !report || !t ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard index={0} tone="brand" icon={<Users className="h-5 w-5" />} label="Clientes ativos" value={num(t.activeCustomers)} hint={`${plural(t.newCustomers, "novo", "novos")} · ${plural(t.returningCustomers, "voltou", "voltaram")}${referred.data ? ` · ${num(referred.data)} por indicação` : ""}`} />
              <StatCard index={1} icon={<Stamp className="h-5 w-5" />} label="Selos emitidos" value={num(t.stampsEarned + t.bonusStamps)} hint={`${plural(t.visits, "visita", "visitas")}${t.bonusStamps ? ` · ${num(t.bonusStamps)} de bônus` : ""}`} />
              <StatCard index={2} icon={<Receipt className="h-5 w-5" />} label="Vendas com QR" value={brl(t.salesAmount)} hint={`${plural(t.salesCount, "venda", "vendas")} (valor informado no QR)`} />
              <StatCard index={3} tone="ink" icon={<Gift className="h-5 w-5" />} label="Resgates" value={num(t.redemptions)} hint={plural(t.stampsRedeemed, "selo usado", "selos usados")} />
            </div>
            <p className="text-sm text-ink-500">
              {t.reviews
                ? <>Nota média dos resgates: <b className="text-ink-800">{t.avgRating!.toFixed(1).replace(".", ",")} ★</b> em {num(t.reviews)} {t.reviews === 1 ? "avaliação" : "avaliações"}</>
                : "Sem avaliações de resgate no período."}
            </p>

            <section className="card p-5 sm:p-6">
              <h3 className="font-bold">Visitas por dia</h3>
              <p className="mb-4 text-sm text-ink-400">Cada cliente conta uma visita por dia, mesmo comprando mais de uma vez.</p>
              <Bars values={report.days.map((d) => d.visits)} labels={report.days.map((d) => br(d.day).slice(0, 5))} labelEvery={labelEvery} unit="visitas" />
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card p-5 sm:p-6">
                <h3 className="mb-4 font-bold">Recompensas mais resgatadas</h3>
                {report.topRewards.length ? <HBars rows={report.topRewards.map((r) => ({ label: r.name, value: r.count }))} />
                  : <p className="text-sm text-ink-400">Nenhum resgate no período.</p>}
              </section>
              <section className="card p-5 sm:p-6">
                <h3 className="mb-4 font-bold">Campanhas enviadas</h3>
                {report.campaigns.length ? (
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-ink-400"><th className="pb-2 font-medium">Campanha</th><th className="pb-2 font-medium">Canal</th><th className="pb-2 text-right font-medium">Alcance</th></tr></thead>
                    <tbody className="divide-y divide-ink-100">
                      {report.campaigns.map((c) => (
                        <tr key={c.title + c.sent_at}>
                          <td className="py-2 pr-2">{c.title}<span className="block text-xs text-ink-400">{br(dayIn(c.sent_at, tz))}</span></td>
                          <td className="py-2 pr-2">{CHANNELS[c.channel] ?? c.channel}</td>
                          <td className="py-2 text-right tabular-nums">{num(c.recipients)}{c.channel === "email" && (c.email_sent || c.email_failed) ? <span className="block text-xs text-ink-400">{num(c.email_sent)} e-mails{c.email_failed ? `, ${num(c.email_failed)} falharam` : ""}</span> : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <p className="text-sm text-ink-400">Nenhuma campanha enviada no período.</p>}
              </section>
            </div>
          </>
        )}
      </div>
    </Page>
  );
}
