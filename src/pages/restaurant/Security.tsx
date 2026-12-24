import { useState } from "react";
import { ScanLine, ShieldCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { dayLabel, plural, when } from "@/lib/format";
import { describeRead, type CardRead } from "@/lib/cardReads";
import { describeFraud, SEVERITY, type FraudAlert } from "@/lib/insights";
import { Badge, Button, EmptyState, LoadError, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";

/** Alertas de selos fora do padrão. A análise roda todo dia; o dono pode pedir na hora. */
export default function Security() {
  const [view, setView] = useState<"open" | "all" | "reads">("open");
  const [busy, setBusy] = useState<string | null>(null);
  const { data, loading, reload } = useLoad(() => (view === "reads" ? Promise.resolve([] as FraudAlert[]) : rpc<FraudAlert[]>("fraud_alerts_list", { p_open_only: view === "open" })), [view]);

  const scan = async () => {
    setBusy("scan");
    try {
      const n = await rpc<number>("scan_fraud_now");
      toast.success(n > 0 ? `${plural(n, "alerta novo", "alertas novos")} nos últimos 7 dias.` : "Nada fora do padrão nos últimos 7 dias.");
      reload();
    } catch (e) { toast.error(techError(e)); } finally { setBusy(null); }
  };

  const resolve = async (id: string, resolution: "ok" | "fraud") => {
    setBusy(id);
    try {
      await rpc("resolve_fraud_alert", { p_id: id, p_resolution: resolution });
      toast.success(resolution === "ok" ? "Marcado como normal." : "Marcado como fraude. Reveja o acesso de quem está envolvido em Configurações.");
      reload();
    } catch (e) { toast.error(techError(e)); } finally { setBusy(null); }
  };

  const list = data ?? [];
  return (
    <Page>
      <PageHeader
        title="Segurança dos selos"
        subtitle="Todo dia o Stamply procura padrões estranhos: volume alto, selo para si mesmo, madrugada, sempre o mesmo cliente."
        actions={<Button variant="soft" loading={busy === "scan"} onClick={scan}>Analisar agora</Button>}
      />
      <div className="mb-4"><Segmented value={view} onChange={setView} options={[{ value: "open", label: "Para revisar" }, { value: "all", label: "Todos (90 dias)" }, { value: "reads", label: "Leituras do cartão" }]} /></div>

      {view === "reads" ? <CardReads /> : loading && !data ? (
        <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState icon={<ShieldCheck />} title="Tudo certo" text={view === "open" ? "Nenhum alerta para revisar." : "Nenhum alerta nos últimos 90 dias."} />
      ) : (
        <ul className="space-y-3">
          {list.map((a) => {
            const d = describeFraud(a);
            return (
              <li key={a.id} className="card flex flex-wrap items-start gap-4 p-4">
                <ShieldAlert className={a.severity === "high" ? "h-6 w-6 text-red-500" : "h-6 w-6 text-amber-500"} aria-hidden />
                <div className="min-w-[200px] flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{d.title} <Badge tone={SEVERITY[a.severity].tone}>Risco {SEVERITY[a.severity].label.toLowerCase()}</Badge></p>
                  <p className="text-sm text-ink-500">{d.text}</p>
                  <p className="text-xs text-ink-400">Dia {dayLabel(a.day)}</p>
                </div>
                {a.resolved_at ? (
                  <Badge tone={a.resolution === "fraud" ? "error" : "ok"}>{a.resolution === "fraud" ? "Fraude" : "Normal"}</Badge>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="soft" disabled={busy === a.id} onClick={() => resolve(a.id, "ok")}>É normal</Button>
                    <Button size="sm" variant="danger" disabled={busy === a.id} onClick={() => resolve(a.id, "fraud")}>É fraude</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}

/** Quem leu qual cartão, quando e no que deu (dono e gerente). */
function CardReads() {
  const { data, loading, error, reload } = useLoad(() => rpc<CardRead[]>("card_reads_list", { p_limit: 200 }), []);
  if (loading && !data) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (error && !data) return <LoadError onRetry={() => reload()} />;
  if (!data?.length) return <EmptyState icon={<ScanLine />} title="Nenhuma leitura ainda" text="Cada código lido ou digitado em Validar resgate aparece aqui." />;
  return (
    <>
      <ul className="card divide-y divide-dashed divide-ink-100" aria-label="Leituras do cartão">
        {data.map((x) => {
          const d = describeRead(x);
          return (
            <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-[180px] flex-1">
                <p className="font-semibold">{x.customer ?? "Código sem cliente"}</p>
                <p className="text-sm text-ink-500">{d.text} · {x.staff ?? "Funcionário removido"}</p>
              </div>
              <Badge tone={d.tone}>{d.label}</Badge>
              <time className="text-sm tabular-nums text-ink-400" dateTime={x.created_at}>{when(x.created_at)}</time>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-ink-400">Últimas 200 leituras, até 90 dias.</p>
    </>
  );
}
