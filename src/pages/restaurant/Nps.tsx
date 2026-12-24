import { useState } from "react";
import { MessageCircle, Smile } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { ago, num } from "@/lib/format";
import { npsBand, npsLevel, whatsappLink } from "@/lib/insights";
import { Badge, Button, EmptyState, Page, PageHeader, Segmented, Skeleton, Switch } from "@/components/ui";

type Answer = { id: string; score: number; comment: string | null; created_at: string; followed_up_at: string | null; customer: string; phone: string | null };
type Summary = {
  answers: number; promoters: number; passives: number; detractors: number; nps: number | null; skipped: number;
  by_month: { month: string; nps: number; answers: number }[]; recent: Answer[];
};

const BAND_TONE = { promoter: "ok", passive: "neutral", detractor: "error" } as const;

/** Nota de satisfação depois da visita: o cliente responde no app e o dono acompanha aqui. */
export default function Nps() {
  const { restaurant, refresh } = useAuth();
  const [days, setDays] = useState<"30" | "90" | "365">("90");
  const [busy, setBusy] = useState<string | null>(null);
  const { data, loading, reload } = useLoad(() => rpc<Summary>("nps_summary", { p_days: Number(days) }), [days]);
  const enabled = (restaurant as { nps_enabled?: boolean } | null)?.nps_enabled !== false;

  const toggle = async (v: boolean) => {
    setBusy("toggle");
    const { error } = await supabase.from("restaurants").update({ nps_enabled: v }).eq("id", restaurant!.id);
    setBusy(null);
    if (error) return toast.error(techError(error));
    toast.success(v ? "Pergunta ligada." : "Pergunta desligada.");
    await refresh();
  };

  const followUp = async (id: string) => {
    setBusy(id);
    try { await rpc("nps_follow_up", { p_id: id }); reload(); } catch (e) { toast.error(techError(e)); } finally { setBusy(null); }
  };

  const level = npsLevel(data?.nps ?? null);
  const total = data?.answers ?? 0;
  const share = (v: number) => (total ? Math.round((v / total) * 100) : 0);

  return (
    <Page>
      <PageHeader title="Satisfação (NPS)" subtitle="Depois de ganhar selo, o cliente responde no app: de 0 a 10, quanto recomendaria a loja?" />

      <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-semibold">Perguntar aos clientes</p>
          <p className="text-sm text-ink-400">No máximo uma vez a cada 60 dias por cliente, até 7 dias depois da visita.</p>
        </div>
        <Switch id="nps-on" label="Perguntar aos clientes" checked={enabled} onChange={(v) => busy !== "toggle" && toggle(v)} />
      </div>

      <div className="mb-4"><Segmented value={days} onChange={setDays} options={[{ value: "30", label: "30 dias" }, { value: "90", label: "90 dias" }, { value: "365", label: "12 meses" }]} /></div>

      <section aria-label="Resultado" className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="card p-4">
          <p className="text-sm text-ink-400">NPS</p>
          {loading && !data ? <Skeleton className="mt-1 h-9 w-16 rounded-lg" /> : <p className="font-display text-4xl font-bold">{data?.nps ?? "—"}</p>}
          <Badge tone={level.tone}>{level.label}</Badge>
        </div>
        <div className="card p-4"><p className="text-sm text-ink-400">Promotores (9–10)</p><p className="font-display text-3xl font-bold text-emerald-600">{share(data?.promoters ?? 0)}%</p><p className="text-xs text-ink-400">{num(data?.promoters ?? 0)} respostas</p></div>
        <div className="card p-4"><p className="text-sm text-ink-400">Neutros (7–8)</p><p className="font-display text-3xl font-bold">{share(data?.passives ?? 0)}%</p><p className="text-xs text-ink-400">{num(data?.passives ?? 0)} respostas</p></div>
        <div className="card p-4"><p className="text-sm text-ink-400">Detratores (0–6)</p><p className="font-display text-3xl font-bold text-red-600">{share(data?.detractors ?? 0)}%</p><p className="text-xs text-ink-400">{num(data?.detractors ?? 0)} respostas</p></div>
      </section>

      {(data?.by_month.length ?? 0) > 1 && (
        <section aria-label="NPS por mês" className="card mb-5 p-4">
          <p className="mb-3 font-semibold">Por mês</p>
          <div className="flex items-end gap-2">
            {data!.by_month.map((m) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-1 text-xs" title={`${m.answers} respostas`}>
                <span className="font-semibold">{m.nps}</span>
                <div className="w-full rounded-t-lg bg-brand-500/70" style={{ height: `${Math.max(4, (m.nps + 100) / 2)}px` }} />
                <span className="text-ink-400">{m.month.slice(5)}/{m.month.slice(2, 4)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <h2 className="mb-3 font-display text-lg font-bold">Últimas respostas</h2>
      {loading && !data ? (
        <Skeleton className="h-24 w-full rounded-2xl" />
      ) : !data?.recent.length ? (
        <EmptyState icon={<Smile />} title="Nenhuma resposta ainda" text="As notas aparecem aqui assim que os clientes responderem." />
      ) : (
        <ul className="space-y-3">
          {data.recent.map((a) => {
            const band = npsBand(a.score);
            const wa = band === "detractor" ? whatsappLink(a.phone, `Olá, ${a.customer.split(" ")[0]}! Aqui é da ${restaurant?.name}. Vimos sua nota e queremos melhorar. O que aconteceu?`) : null;
            return (
              <li key={a.id} className="card flex flex-wrap items-start gap-4 p-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-subtle font-display text-lg font-bold">{a.score}</span>
                <div className="min-w-[200px] flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">{a.customer} <Badge tone={BAND_TONE[band]}>{band === "promoter" ? "Promotor" : band === "passive" ? "Neutro" : "Detrator"}</Badge></p>
                  {a.comment && <p className="text-sm text-ink-600">“{a.comment}”</p>}
                  <p className="text-xs text-ink-400">{ago(a.created_at)}</p>
                </div>
                {band === "detractor" && (a.followed_up_at ? <Badge tone="ok">Retorno feito</Badge> : (
                  <div className="flex gap-2">
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
                    <Button size="sm" variant="soft" disabled={busy === a.id} onClick={() => followUp(a.id)}>Já falei com o cliente</Button>
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {(data?.skipped ?? 0) > 0 && <p className="mt-4 text-xs text-ink-400">{num(data!.skipped)} clientes preferiram não responder no período.</p>}
    </Page>
  );
}
