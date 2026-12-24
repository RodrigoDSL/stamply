import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useDraft } from "@/lib/useDraft";
import { ChallengesSection } from "@/components/ChallengesSection";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, CalendarDays, Mail, Megaphone, MessageCircle, Pencil, Plus, Send, Smartphone, Sparkles, Target, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { rpc, rpcAll, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { AUDIENCES, CHANNELS } from "@/lib/config";
import { errorText, techError } from "@/lib/errors";
import { functionError } from "@/lib/functions";
import { brl, num, pct, plural, when } from "@/lib/format";
import { whatsappLink } from "@/lib/insights";
import { parseMoney } from "@/lib/money";
import type { AiSuggestion, Audience, Campaign, Channel, Goals } from "@/lib/types";
import { Badge, Button, EmptyState, Field, LoadError, Page, PageHeader, Sheet, Skeleton, Spinner } from "@/components/ui";
import { AutomationsSection } from "@/components/AutomationsSection";

type Draft = {
  id?: string;
  title: string;
  channel: Channel;
  audience: Audience;
  message: string;
  mechanics: string;
  duration_days: string;
  expected_impact: string;
  kpis: string;
  source: "manual" | "ai";
};
const blank: Draft = { title: "", channel: "push", audience: "all", message: "", mechanics: "", duration_days: "7", expected_impact: "", kpis: "", source: "manual" };
const channelIcon = { push: Smartphone, whatsapp: MessageCircle, email: Mail } as const;
type AudienceRow = { customer_id: string; full_name: string; phone: string | null; email: string | null; marketing_opt_in: boolean };

/** "120 enviados · 112 entregues · 48 abertos · 3 devolvidos" (só mostra o que já tem número). */
export function emailSummary(c: Pick<Campaign, "email_sent" | "email_failed" | "email_delivered" | "email_opened" | "email_bounced">): string {
  const parts = [`${num(c.email_sent ?? 0)} enviados`];
  if (c.email_delivered) parts.push(`${num(c.email_delivered)} entregues`);
  if (c.email_opened) parts.push(`${num(c.email_opened)} abertos`);
  if (c.email_bounced) parts.push(`${num(c.email_bounced)} devolvidos`);
  if (c.email_failed) parts.push(`${num(c.email_failed)} falharam`);
  return parts.join(" · ");
}

export default function Campaigns() {
  const { restaurant } = useAuth();
  // rascunho da campanha/mensagem aberta sobrevive a trocar de aba ou recarregar; sai ao salvar ou fechar
  const [draft, setDraft] = useDraft<Draft | null>("campanha", null);
  const [sending, setSending] = useState<Campaign | null>(null);
  // vindo de Clientes ("Chamar de volta"): abre uma campanha já com o público escolhido
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const pub = params.get("publico");
    if (pub && pub in AUDIENCES) {
      setDraft({ ...blank, audience: pub as Audience, title: pub === "inactive_30" || pub === "at_risk" ? "Sentimos sua falta" : "" });
      setParams({}, { replace: true });
    }
  }, []);
  const list = useLoad(async () => {
    const { data, error } = await supabase.from("campaigns").select("*").eq("restaurant_id", restaurant!.id).neq("status", "archived").order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as Campaign[];
  }, [restaurant?.id]);

  const useSuggestion = (s: AiSuggestion) => {
    setDraft({
      title: s.title,
      channel: s.channel,
      audience: s.audience,
      message: s.message,
      mechanics: s.how_it_works,
      duration_days: String(s.duration_days),
      expected_impact: s.expected_impact,
      kpis: s.kpis.join("\n"),
      source: "ai"
    });
  };

  const archive = async (c: Campaign) => {
    if (!window.confirm(`Arquivar "${c.title}"? Ela sai desta lista.`)) return;
    const { error } = await supabase.from("campaigns").update({ status: "archived" }).eq("id", c.id);
    if (error) return toast.error(techError(error));
    list.reload(true);
  };

  return (
    <Page>
      <PageHeader title="Campanhas" subtitle="Crie e gerencie campanhas de marketing por push, WhatsApp ou e-mail."
        actions={<Button icon={<Plus className="h-5 w-5" />} onClick={() => setDraft({ ...blank })}>Nova campanha</Button>} />

      <AiPanel onUse={useSuggestion} />

      <AutomationsSection />

      <ChallengesSection />

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold">Suas campanhas</h2>
        {list.loading && !list.data ? (
          <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : list.error && !list.data ? (
          <LoadError onRetry={() => list.reload()} />
        ) : !list.data?.length ? (
          <EmptyState icon={<Megaphone />} title="Nenhuma campanha ainda" text="Use as recomendações com IA acima ou crie uma do zero." />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {list.data.map((c, i) => {
              const Icon = channelIcon[c.channel];
              return (
                <motion.li key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card flex flex-col p-5">
                  <div className="flex items-start gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.title}</p>
                      <p className="text-sm text-ink-400">{CHANNELS[c.channel]} · {AUDIENCES[c.audience]}</p>
                    </div>
                    {c.status === "sent" ? <Badge tone="ok">Enviada</Badge> : <Badge>Rascunho</Badge>}
                  </div>
                  <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm text-ink-600">{c.message}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {c.source === "ai" && <Badge tone="brand"><Sparkles className="h-3 w-3" /> Sugerida pela IA</Badge>}
                    {c.duration_days && <Badge><CalendarDays className="h-3 w-3" /> {plural(c.duration_days, "dia", "dias")}</Badge>}
                    {c.status === "sent" && <Badge tone="ink">{plural(c.recipients_count, "destinatário", "destinatários")} · {when(c.sent_at)}</Badge>}
                    {c.channel === "email" && (c.email_sent || c.email_failed) ? (
                      <Badge tone={c.email_failed || c.email_bounced ? "warn" : "ok"}><Mail className="h-3 w-3" /> {emailSummary(c)}</Badge>
                    ) : null}
                  </div>
                  <div className="mt-auto flex gap-2 pt-4">
                    {c.status !== "sent" && (
                      <>
                        <Button size="sm" icon={<Send className="h-4 w-4" />} onClick={() => setSending(c)}>Enviar</Button>
                        <Button size="sm" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setDraft({
                          id: c.id, title: c.title, channel: c.channel, audience: c.audience, message: c.message, mechanics: c.mechanics ?? "",
                          duration_days: c.duration_days ? String(c.duration_days) : "", expected_impact: c.expected_impact ?? "", kpis: (c.kpis ?? []).join("\n"), source: c.source
                        })}>Editar</Button>
                      </>
                    )}
                    <Button size="sm" variant="ghost" className="ml-auto text-ink-400" icon={<Trash2 className="h-4 w-4" />} onClick={() => archive(c)}>Arquivar</Button>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Editar campanha" : draft?.source === "ai" ? "Campanha sugerida pela IA" : "Nova campanha"} wide>
        {draft && <CampaignForm draft={draft} onChange={setDraft} onDone={() => { setDraft(null); list.reload(true); }} />}
      </Sheet>
      <Sheet open={!!sending} onClose={() => setSending(null)} title="Enviar campanha" wide>
        {sending && <SendFlow c={sending} onDone={() => { setSending(null); list.reload(true); }} />}
      </Sheet>
    </Page>
  );
}

/* ---------------- Recomendações com IA ---------------- */
function AiPanel({ onUse }: { onUse: (s: AiSuggestion) => void }) {
  const { restaurant } = useAuth();
  const [g, setG] = useState({ main_objective: "", target_audience: "", monthly_active_goal: "", return_rate_goal: "", avg_ticket: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ suggestions: AiSuggestion[]; metrics: Record<string, unknown> } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const saved = useLoad(async () => {
    const { data } = await supabase.from("loyalty_goals").select("*").eq("restaurant_id", restaurant!.id).maybeSingle();
    return data as Goals | null;
  }, [restaurant?.id]);

  useEffect(() => {
    const d = saved.data;
    if (!d) return;
    setG({
      main_objective: d.main_objective ?? "",
      target_audience: d.target_audience ?? "",
      monthly_active_goal: d.monthly_active_goal?.toString() ?? "",
      return_rate_goal: d.return_rate_goal?.toString() ?? "",
      avg_ticket: d.avg_ticket?.toString().replace(".", ",") ?? "",
      notes: d.notes ?? ""
    });
  }, [saved.data]);

  const toNum = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

  const generate = async (e: FormEvent) => {
    e.preventDefault();
    if (!g.main_objective.trim()) return setErr("Informe o objetivo principal.");
    if (g.avg_ticket.trim() && parseMoney(g.avg_ticket) === null) return setErr("Confira o ticket médio, por exemplo 35,90.");
    setErr(null);
    setBusy(true);
    setRes(null);
    const goals = {
      restaurant_id: restaurant!.id,
      main_objective: g.main_objective.trim(),
      target_audience: g.target_audience.trim() || null,
      monthly_active_goal: toNum(g.monthly_active_goal),
      return_rate_goal: toNum(g.return_rate_goal),
      avg_ticket: parseMoney(g.avg_ticket),
      notes: g.notes.trim() || null
    };
    try {
      const up = await supabase.from("loyalty_goals").upsert(goals);
      if (up.error) throw up.error;
      const { data, error } = await supabase.functions.invoke("campaign-recommendations", { body: { goals } });
      if (error) throw await functionError(error);
      if (!data?.ok) throw new Error(data?.message ?? "A IA não respondeu. Tente de novo.");
      setRes({ suggestions: data.suggestions, metrics: data.metrics });
    } catch (e2) {
      setErr(techError(e2));
    } finally {
      setBusy(false);
    }
  };

  const m = res?.metrics as Record<string, number | null> | undefined;

  return (
    <section className="card overflow-hidden">
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-brand-500" /><h2 className="text-lg font-bold">Recomendações com IA</h2></div>
        <p className="mt-1 text-sm text-ink-500">Conte seus objetivos e receba 3 campanhas sob medida, baseadas nos números reais do seu programa nos últimos 30 dias.</p>

        <form onSubmit={generate} className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Objetivo principal *" htmlFor="g1"><input id="g1" className="input" maxLength={200} placeholder="Ex.: Trazer clientes de volta" value={g.main_objective} onChange={(e) => setG({ ...g, main_objective: e.target.value })} /></Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Público que quer atingir" htmlFor="g2"><input id="g2" className="input" maxLength={200} placeholder="Ex.: Estudantes da faculdade ao lado" value={g.target_audience} onChange={(e) => setG({ ...g, target_audience: e.target.value })} /></Field>
          </div>
          <Field label="Meta de clientes ativos por mês" htmlFor="g3"><input id="g3" className="input" inputMode="numeric" value={g.monthly_active_goal} onChange={(e) => setG({ ...g, monthly_active_goal: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="Meta de retorno (%)" htmlFor="g4"><input id="g4" className="input" inputMode="decimal" value={g.return_rate_goal} onChange={(e) => setG({ ...g, return_rate_goal: e.target.value.replace(/[^\d,.]/g, "") })} /></Field>
          <Field label="Ticket médio atual (R$)" htmlFor="g5"><input id="g5" className="input" inputMode="decimal" value={g.avg_ticket} onChange={(e) => setG({ ...g, avg_ticket: e.target.value.replace(/[^\d,.]/g, "") })} /></Field>
          <div className="md:col-span-2">
            <Field label="Observações" htmlFor="g6"><textarea id="g6" rows={3} className="input py-3" maxLength={600} placeholder="Ex.: Movimento fraco no início da semana" value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} /></Field>
          </div>
          {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 md:col-span-2">{err}</p>}
          <div className="md:col-span-2">
            <Button type="submit" loading={busy} icon={<Wand2 className="h-5 w-5" />}>{res ? "Gerar novas recomendações" : "Gerar recomendações"}</Button>
          </div>
        </form>
      </div>

      <AnimatePresence>
        {busy && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3 border-t-2 border-dashed border-ink-100 bg-ink-50 px-6 py-5 text-ink-500">
            <Spinner /> Analisando os números da loja e montando as campanhas…
          </motion.div>
        )}
        {res && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-t-2 border-dashed border-ink-100 bg-ink-50 p-5 sm:p-6">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-100">
              <p className="flex items-center gap-2 text-sm font-semibold"><BarChart3 className="h-4 w-4 text-brand-500" /> Números reais usados pela IA (últimos 30 dias)</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                {[
                  ["Clientes ativos", num(m?.active_customers ?? 0)],
                  ["Taxa de retorno", pct(m?.return_rate ?? null)],
                  ["Visitas", num(m?.visits ?? 0)],
                  ["Selos emitidos", num(m?.stamps_issued ?? 0)],
                  ["Resgates", num(m?.redemptions_confirmed ?? 0)],
                  ["Novos clientes", num(m?.new_customers ?? 0)],
                  ["Sumidos", num(m?.inactive_customers ?? 0)],
                  ["Ticket médio informado", m?.avg_ticket ? brl(m.avg_ticket) : "—"]
                ].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-ink-50 px-3 py-2"><p className="font-display font-bold">{v}</p><p className="text-xs text-ink-400">{l}</p></div>
                ))}
              </div>
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              {res.suggestions.map((s, i) => {
                const Icon = channelIcon[s.channel] ?? Megaphone;
                return (
                  <motion.article key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }} className="ticket-wrap">
                    <div className="ticket flex h-full flex-col bg-white" style={{ ["--notch-y" as string]: "76px" }}>
                      <div className="flex h-[76px] items-center gap-3 px-5">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500 font-display font-bold text-navy">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="truncate font-display font-bold">{s.title}</p>
                          <p className="flex items-center gap-1 text-xs text-ink-400"><Icon className="h-3.5 w-3.5" /> {CHANNELS[s.channel]} · {s.duration_days} dias</p>
                        </div>
                      </div>
                      <div className="mx-5 border-t-2 border-dashed border-ink-100" />
                      <div className="flex flex-1 flex-col gap-3 p-5 text-sm">
                        <div className="rounded-xl bg-brand-50 p-3 italic text-ink-700">“{s.message}”</div>
                        <div><p className="font-semibold">Como funciona</p><p className="text-ink-600">{s.how_it_works}</p></div>
                        <div><p className="font-semibold">Público</p><p className="text-ink-600">{AUDIENCES[s.audience] ?? s.audience}</p></div>
                        <div><p className="flex items-center gap-1 font-semibold"><Target className="h-4 w-4 text-brand-500" /> Impacto esperado</p><p className="text-ink-600">{s.expected_impact}</p></div>
                        <div><p className="font-semibold">O que acompanhar</p><ul className="list-inside list-disc text-ink-600">{s.kpis.map((k) => <li key={k}>{k}</li>)}</ul></div>
                        {s.rationale && <p className="text-xs text-ink-400">{s.rationale}</p>}
                        <Button className="mt-auto w-full" onClick={() => onUse(s)}>Usar esta campanha</Button>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ---------------- Formulário ---------------- */
function CampaignForm({ draft, onChange, onDone }: { draft: Draft; onChange: (d: Draft) => void; onDone: () => void }) {
  const { restaurant } = useAuth();
  const [d, setDLocal] = useState(draft);
  const setD = (v: Draft) => { setDLocal(v); onChange(v); };
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    setCount(null);
    rpcAll<AudienceRow>("campaign_audience", { p_audience: d.audience }, "customer_id")
      .then((rows) => live && setCount(d.channel === "push" ? rows.length : rows.filter((r) => (d.channel === "email" ? r.email : r.phone)).length))
      .catch(() => live && setCount(null));
    return () => {
      live = false;
    };
  }, [d.audience, d.channel]);

  const limit = d.channel === "push" ? 240 : d.channel === "whatsapp" ? 700 : 1000;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (d.title.trim().length < 2) return toast.error("Dê um nome à campanha.");
    if (d.message.trim().length < 2) return toast.error("Escreva a mensagem.");
    const body = {
      title: d.title.trim(),
      channel: d.channel,
      audience: d.audience,
      message: d.message.trim().slice(0, limit),
      mechanics: d.mechanics.trim() || null,
      duration_days: d.duration_days ? Math.min(365, Math.max(1, Math.round(Number(d.duration_days)))) : null,
      expected_impact: d.expected_impact.trim() || null,
      kpis: d.kpis.split(/\n|;/).map((k) => k.trim()).filter(Boolean).slice(0, 8),
      source: d.source
    };
    setBusy(true);
    const { error } = d.id
      ? await supabase.from("campaigns").update(body).eq("id", d.id)
      : await supabase.from("campaigns").insert({ ...body, restaurant_id: restaurant!.id });
    setBusy(false);
    if (error) return toast.error(techError(error));
    toast.success(d.id ? "Campanha atualizada." : "Campanha salva como rascunho.");
    onDone();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {d.source === "ai" && <p className="flex items-center gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-800"><Sparkles className="h-4 w-4" /> Preenchida pela IA. Revise antes de salvar.</p>}
      <Field label="Nome da campanha" htmlFor="ct"><input id="ct" className="input" maxLength={100} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Canal" htmlFor="cc">
          <select id="cc" className="input" value={d.channel} onChange={(e) => setD({ ...d, channel: e.target.value as Channel })}>
            {Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Público" htmlFor="ca" hint={count === null ? "Calculando alcance…" : `${num(count)} ${count === 1 ? "cliente alcançável" : "clientes alcançáveis"}${d.channel !== "push" ? " (com consentimento)" : ""}`}>
          <select id="ca" className="input" value={d.audience} onChange={(e) => setD({ ...d, audience: e.target.value as Audience })}>
            {Object.entries(AUDIENCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Mensagem" htmlFor="cm" hint={`${d.message.length}/${limit} caracteres`}>
        <textarea id="cm" rows={4} className="input py-3" maxLength={limit} value={d.message} onChange={(e) => setD({ ...d, message: e.target.value })} />
      </Field>
      <Field label="Como funciona" htmlFor="cf"><textarea id="cf" rows={2} className="input py-3" value={d.mechanics} onChange={(e) => setD({ ...d, mechanics: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
        <Field label="Duração (dias)" htmlFor="cd"><input id="cd" type="number" min={1} max={365} className="input" value={d.duration_days} onChange={(e) => setD({ ...d, duration_days: e.target.value })} /></Field>
        <Field label="Impacto esperado" htmlFor="ci"><input id="ci" className="input" value={d.expected_impact} onChange={(e) => setD({ ...d, expected_impact: e.target.value })} /></Field>
      </div>
      <Field label="O que acompanhar (um por linha)" htmlFor="ck"><textarea id="ck" rows={3} className="input py-3" value={d.kpis} onChange={(e) => setD({ ...d, kpis: e.target.value })} /></Field>
      <Button type="submit" className="w-full" size="lg" loading={busy}>{d.id ? "Salvar alterações" : "Salvar campanha"}</Button>
    </form>
  );
}

/* ---------------- Envio ---------------- */
type WaUsage = { ok: boolean; cap_cents: number; spent_cents: number; price_cents: number; remaining_messages: number; sent: number; delivered: number; failed: number };

function SendFlow({ c, onDone }: { c: Campaign; onDone: () => void }) {
  const { restaurant } = useAuth();
  const { data, loading, error: audienceError, reload } = useLoad(() => rpcAll<AudienceRow>("campaign_audience", { p_audience: c.audience }, "customer_id"), [c.id]);
  const [busy, setBusy] = useState(false);
  const reach = useMemo(() => (data ?? []).filter((r) => (c.channel === "email" ? r.email : c.channel === "whatsapp" ? r.phone : true)), [data, c.channel]);
  const text = `${restaurant?.name}: ${c.message}`;

  const dispatch = async () => {
    const r = await rpc<{ ok: boolean; recipients?: number; error?: string }>("dispatch_campaign", { p_campaign_id: c.id });
    if (!r.ok) throw new Error(errorText(r.error ?? ""));
    return r.recipients ?? 0;
  };

  const sendPush = async () => {
    setBusy(true);
    try {
      const { data: r, error } = await supabase.functions.invoke("send-campaign", { body: { campaign_id: c.id } });
      if (error) throw await functionError(error);
      // plano sem push no celular (ou função ainda na versão antiga): sai só dentro do app
      const inAppOnly = !r?.ok && (r?.code === "in_app_only" || r?.message === "Esta campanha não é de e-mail.");
      if (!r?.ok && !inAppOnly) throw new Error(r?.message ?? "Falha no envio.");
      const n = inAppOnly ? await dispatch() : (r.in_app as number);
      const phone = r?.pushed ? ` ${plural(r.pushed, "recebeu", "receberam")} também no celular.` : "";
      toast.success(`Aviso enviado para ${plural(n, "cliente", "clientes")} no app.${phone}`);
      onDone();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const sendEmail = async () => {
    setBusy(true);
    try {
      const { data: r, error } = await supabase.functions.invoke("send-campaign", { body: { campaign_id: c.id } });
      if (error) throw await functionError(error);
      if (!r?.ok) throw new Error(r?.message ?? "Falha no envio.");
      if (r.failed) toast.warning(`E-mail enviado para ${plural(r.sent, "cliente", "clientes")}; ${plural(r.failed, "falhou", "falharam")}.`);
      else toast.success(`E-mail enviado para ${plural(r.sent, "cliente", "clientes")}.`);
      onDone();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const usage = useLoad(
    () => (c.channel === "whatsapp" ? rpc<WaUsage>("my_whatsapp_usage") : Promise.resolve(null)),
    [c.id]
  );
  const [cap, setCap] = useState("");
  useEffect(() => {
    if (usage.data?.ok) setCap(String(Math.round(usage.data.cap_cents / 100)));
  }, [usage.data?.cap_cents]);

  const saveCap = async () => {
    const value = parseMoney(cap.trim() || "0");
    const reais = Math.round(value ?? 0);
    if (value === null) return toast.error("Informe um limite entre R$ 0 e R$ 100.000.");
    setBusy(true);
    const { error } = await supabase.from("restaurants").update({ whatsapp_monthly_cap_cents: reais * 100 }).eq("id", restaurant!.id);
    setBusy(false);
    if (error) return toast.error(techError(error));
    toast.success(reais ? `Limite do mês: ${brl(reais)}.` : "Envio automático desligado.");
    usage.reload(true);
  };

  const sendWhatsappAuto = async () => {
    setBusy(true);
    try {
      const { data: r, error } = await supabase.functions.invoke("send-whatsapp", { body: { campaign_id: c.id } });
      if (error) throw await functionError(error);
      if (!r?.ok) throw new Error(r?.message ?? "Falha no envio.");
      const extra = [r.failed ? `${num(r.failed)} falharam (sem custo)` : "", r.skipped_budget ? `${num(r.skipped_budget)} ficaram fora pelo limite do mês` : ""].filter(Boolean).join("; ");
      (extra ? toast.warning : toast.success)(`WhatsApp enviado para ${num(r.sent)} clientes.${extra ? " " + extra + "." : ""}`);
      onDone();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const finishWhatsapp = async () => {
    setBusy(true);
    try {
      await dispatch();
      toast.success("Campanha marcada como enviada.");
      onDone();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="py-10 text-center"><Spinner /></div>;
  if (audienceError && !data) return <LoadError title="Não foi possível carregar o público" onRetry={() => reload()} />;

  return (
    <div>
      <div className="coupon-edge bg-ink-50 px-5 py-5">
        <p className="font-semibold">{c.title}</p>
        <p className="mt-1 whitespace-pre-line text-sm text-ink-600">{c.message}</p>
        <p className="mt-2 text-xs text-ink-400">{CHANNELS[c.channel]} · {AUDIENCES[c.audience]}</p>
      </div>

      <p className="mt-5 font-display text-3xl font-bold">{num(reach.length)}</p>
      <p className="text-sm text-ink-500">
        {c.channel === "push" ? "clientes recebem o aviso dentro do app" : c.channel === "email" ? "clientes com e-mail e consentimento" : "clientes com celular e consentimento"}
        {data && reach.length < data.length && c.channel !== "push" ? ` (de ${num(data.length)} no público)` : ""}
      </p>

      {reach.length === 0 ? (
        <p className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">Ninguém deste público pode receber por este canal agora. Tente outro público ou o canal Push.</p>
      ) : c.channel === "push" ? (
        <Button className="mt-6 w-full" size="lg" loading={busy} icon={<Send className="h-5 w-5" />} onClick={sendPush}>Enviar agora</Button>
      ) : c.channel === "email" ? (
        <Button className="mt-6 w-full" size="lg" loading={busy} icon={<Mail className="h-5 w-5" />} onClick={sendEmail}>Enviar e-mails</Button>
      ) : (
        <>
          {usage.data?.ok && (() => {
            const u = usage.data;
            const fits = Math.min(reach.length, u.remaining_messages);
            return (
              <div className="mt-5 rounded-2xl ring-1 ring-ink-100 p-4">
                <p className="font-semibold">Envio automático (WhatsApp oficial)</p>
                <p className="mt-1 text-sm text-ink-500">
                  {brl(u.price_cents / 100)} por mensagem entregue. Neste mês: {brl(u.spent_cents / 100)} de {brl(u.cap_cents / 100)}
                  {u.sent ? ` · ${num(u.delivered)} de ${num(u.sent)} entregues` : ""}.
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-100" aria-hidden>
                  <div className="h-full bg-emerald-500" style={{ width: `${u.cap_cents ? Math.min(100, (u.spent_cents / u.cap_cents) * 100) : 0}%` }} />
                </div>
                <div className="mt-3 flex items-end gap-2">
                  <Field label="Limite de gasto por mês (R$)" htmlFor="wacap" hint="0 = automático desligado. Nunca passamos deste valor.">
                    <input id="wacap" className="input" inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/[^0-9]/g, ""))} />
                  </Field>
                  <Button variant="outline" className="mb-[22px]" loading={busy} onClick={saveCap}>Salvar</Button>
                </div>
                {u.cap_cents > 0 && (
                  <>
                    <p className="text-sm text-ink-600">
                      {fits === reach.length
                        ? <>Custo estimado: <b>{brl((fits * u.price_cents) / 100)}</b> para {num(fits)} clientes.</>
                        : <>O limite cobre <b>{num(fits)}</b> de {num(reach.length)} clientes ({brl((fits * u.price_cents) / 100)}). Os demais ficam de fora.</>}
                    </p>
                    <Button className="mt-3 w-full" size="lg" loading={busy} disabled={fits === 0} icon={<MessageCircle className="h-5 w-5" />} onClick={sendWhatsappAuto}>
                      {fits === 0 ? "Limite do mês atingido" : "Enviar automático"}
                    </Button>
                  </>
                )}
              </div>
            );
          })()}
          <p className="mt-5 text-sm text-ink-500">{usage.data?.ok && usage.data.cap_cents > 0 ? "Ou envie manualmente, sem custo: abra" : "Abra"} cada conversa e envie pelo seu WhatsApp. Depois marque a campanha como enviada.</p>
          <ul className="mt-3 max-h-64 divide-y divide-ink-100 overflow-y-auto rounded-2xl ring-1 ring-ink-100">
            {reach.map((r) => (
              <li key={r.customer_id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="truncate">{r.full_name} · {r.phone}</span>
                <a className="chip shrink-0 bg-emerald-50 py-2 text-emerald-700" target="_blank" rel="noreferrer"
                  href={whatsappLink(r.phone, text) ?? undefined}>
                  <MessageCircle className="h-4 w-4" /> Abrir
                </a>
              </li>
            ))}
          </ul>
          <Button className="mt-5 w-full" size="lg" variant="dark" loading={busy} onClick={finishWhatsapp}>Marcar como enviada</Button>
        </>
      )}
      <p className="mt-4 text-xs text-ink-400">Todos do público também recebem a mensagem na aba Avisos do app.</p>
    </div>
  );
}
