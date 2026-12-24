import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, Ban, Expand, Minus, Plus, RefreshCw, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { isAdmin } from "@/lib/access";
import { supabase, rpc } from "@/lib/supabase";
import { APP_URL, appUrlFromEnv, looksLikePreview, saleQrUrl } from "@/lib/config";
import { errorText, techError } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { useLoad } from "@/lib/useLoad";
import { loadNames } from "@/lib/restaurantData";
import type { CounterPerson } from "@/lib/counter";
import { brl, cn, plural, when } from "@/lib/format";
import type { SaleQr } from "@/lib/types";
import { Badge, Button, Field, Page, PageHeader } from "@/components/ui";
import { Countdown } from "@/components/Countdown";
import { campaignConditions, campaignProblem, type StampCampaign } from "@/lib/stampCampaigns";
import { SuccessMark } from "@/components/Celebrate";

type Active = { id: string; token: string; short_code: string; stamps: number; expires_at: string; created_at: string; status: SaleQr["status"]; used_by?: string | null };
const TTLS = [2, 5, 10, 15];
const PRESETS = [1, 2, 3, 5, 10];

const STATUS: Record<SaleQr["status"], { t: string; tone: "ok" | "warn" | "neutral" | "error" | "brand" }> = {
  active: { t: "Ativo", tone: "brand" },
  used: { t: "Usado", tone: "ok" },
  expired: { t: "Expirado", tone: "neutral" },
  cancelled: { t: "Cancelado", tone: "error" }
};

export default function SaleQR() {
  const { restaurant, role } = useAuth();
  const isOwner = isAdmin(role);
  const [stamps, setStamps] = useState(1);
  const [ttl, setTtl] = useState(5);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<Active | null>(null);
  const [usedName, setUsedName] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [campaignId, setCampaignId] = useState<string | null>(null);

  // cartelas de campanha ativas da marca (o caixa marca quando a compra vale)
  const campaigns = useLoad(async () => {
    const { data } = await supabase.from("stamp_campaigns").select("*").eq("brand_id", restaurant!.brand_id).eq("is_active", true).order("name");
    return (data ?? []) as StampCampaign[];
  }, [restaurant?.brand_id]);

  const recent = useLoad(async () => {
    const { data, error } = await supabase.from("sale_qr_codes").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false }).limit(20);
    if (error) throw error;
    const rows = (data ?? []) as SaleQr[];
    const [names, people] = await Promise.all([
      loadNames(rows.flatMap((r) => [r.used_by ?? "", r.created_by ?? ""])),
      rows.some((r) => r.counter_person_id) ? rpc<CounterPerson[]>("counter_people_list").catch(() => []) : Promise.resolve([] as CounterPerson[])
    ]);
    return { rows, names, people: Object.fromEntries(people.map((p) => [p.id, p.name])) as Record<string, string> };
  }, [restaurant?.id]);

  // o QR exibido muda de estado ao vivo quando o cliente lê
  useEffect(() => {
    if (!qr) return;
    const ch = supabase
      .channel("qr-" + qr.id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sale_qr_codes", filter: `id=eq.${qr.id}` }, (p) => {
        const n = p.new as SaleQr;
        setQr((q) => (q && q.id === n.id ? { ...q, status: n.status, used_by: n.used_by } : q));
        recent.reload(true);
      })
      .subscribe();
    const poll = setInterval(async () => {
      const { data } = await supabase.from("sale_qr_codes").select("status, used_by").eq("id", qr.id).maybeSingle();
      if (data && data.status !== "active") setQr((q) => (q && q.id === qr.id ? { ...q, status: data.status as SaleQr["status"], used_by: data.used_by as string | null } : q));
    }, 4000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qr?.id]);

  useEffect(() => {
    if (qr?.status === "used" && qr.used_by) {
      if (navigator.vibrate) navigator.vibrate(80);
      loadNames([qr.used_by]).then((n) => setUsedName(n[qr.used_by!] ?? "Cliente"));
    } else setUsedName(null);
  }, [qr?.status, qr?.used_by]);

  const generate = async () => {
    const v = parseMoney(amount);
    if (amount.trim() && v === null) return toast.error("Confira o valor da venda, por exemplo 35,90.");
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string } & Omit<Active, "status">>("create_sale_qr", {
        p_stamps: stamps,
        p_ttl_minutes: ttl,
        p_note: note.trim() || null,
        p_amount: v && v > 0 ? v : null,
        p_campaign_id: campaignId
      });
      if (!r.ok) return toast.error(errorText(r.error ?? ""));
      setQr({ ...r, status: "active" });
      setAmount("");
      setNote("");
      setCampaignId(null);
      recent.reload(true);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    const r = await rpc<{ ok: boolean }>("cancel_sale_qr", { p_id: id }).catch(() => ({ ok: false }));
    if (r.ok) {
      toast("QR cancelado.");
      if (qr?.id === id) setQr((q) => (q ? { ...q, status: "cancelled" } : q));
      recent.reload(true);
    }
  };

  const expired = qr && qr.status === "active" && new Date(qr.expires_at).getTime() <= Date.now();
  const urlWarn = !appUrlFromEnv || looksLikePreview(APP_URL);

  const qrView = qr && (
    <>
      {qr.status === "used" ? (
        <motion.div key="used" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-6 text-center">
          <SuccessMark size={96} />
          <p className="mt-4 font-display text-2xl font-bold">Selos entregues!</p>
          <p className="text-ink-500">{plural(qr.stamps, "selo", "selos")} para {usedName ?? "o cliente"}</p>
        </motion.div>
      ) : qr.status === "cancelled" || expired || qr.status === "expired" ? (
        <motion.div key="dead" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-8 text-center text-ink-500">
          <Ban className="h-12 w-12 text-ink-300" />
          <p className="mt-3 font-semibold">{qr.status === "cancelled" ? "QR cancelado" : "QR expirado sem uso"}</p>
        </motion.div>
      ) : (
        <motion.div key="live" data-counter-busy initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center">
          <div className="rounded-3xl bg-white p-3 ring-4 ring-brand-100">
            <QRCodeSVG value={saleQrUrl(qr.token)} size={full ? 320 : 232} level="M" fgColor="#1F2A44" marginSize={1} />
          </div>
          <p className="mt-3 text-sm text-ink-400">Código para digitar</p>
          <p className="font-display text-3xl font-extrabold tracking-[0.22em]">{qr.short_code}</p>
          <Countdown className="mt-4" until={qr.expires_at} total={new Date(qr.expires_at).getTime() - new Date(qr.created_at).getTime()} onEnd={() => setQr((q) => (q ? { ...q } : q))} />
          <p className="mt-3 flex items-center gap-2 text-sm text-ink-400">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-500" /></span>
            Aguardando o cliente escanear
          </p>
        </motion.div>
      )}
    </>
  );

  return (
    <Page>
      <PageHeader title="QR de venda" subtitle="Depois do pagamento, gere um QR de uso único. O cliente escaneia e recebe os selos na hora." />

      {urlWarn && (
        <div className="mb-6 flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p>
            Os QR estão apontando para <b>{APP_URL}</b>. Para não depender da pré-visualização, defina <code>VITE_PUBLIC_APP_URL</code> com o endereço publicado e publique de novo.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card p-5 sm:p-6">
          <h2 className="text-lg font-bold">Quantos selos vale esta venda?</h2>
          <p className="text-sm text-ink-400">Ex.: 3 cafés = 3 selos. De 1 a 50.</p>
          <div className="mt-5 flex items-center justify-center gap-4">
            <motion.button whileTap={{ scale: 0.9 }} onClick={() => setStamps((s) => Math.max(1, s - 1))} className="grid h-14 w-14 place-items-center rounded-2xl bg-ink-100 text-ink-700" aria-label="Menos um selo"><Minus /></motion.button>
            <div className="w-32 text-center">
              <motion.p key={stamps} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="font-display text-6xl font-extrabold text-accent tabular-nums">{stamps}</motion.p>
              <p className="text-sm text-ink-400">{stamps === 1 ? "selo" : "selos"}</p>
            </div>
            <motion.button whileTap={{ scale: 0.9 }} onClick={() => setStamps((s) => Math.min(50, s + 1))} className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-navy" aria-label="Mais um selo"><Plus /></motion.button>
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {PRESETS.map((p) => (
              <button key={p} onClick={() => setStamps(p)} className={cn("min-h-[40px] min-w-[52px] rounded-xl px-3 font-semibold", stamps === p ? "bg-ink-800 text-white" : "bg-ink-50 text-ink-600 ring-1 ring-ink-100")}>{p}</button>
            ))}
            <input type="number" min={1} max={50} aria-label="Selos" className="input h-10 min-h-0 w-20 text-center" value={stamps}
              onChange={(e) => setStamps(Math.min(50, Math.max(1, Math.round(Number(e.target.value) || 1))))} />
          </div>

          <div className="dash-y my-6" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Validade do QR" htmlFor="ttl">
              <select id="ttl" className="input" value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>
                {TTLS.map((t) => <option key={t} value={t}>{t} minutos</option>)}
              </select>
            </Field>
            <Field label="Valor da venda (opcional)" htmlFor="amt">
              <input id="amt" className="input" inputMode="decimal" placeholder="R$ 0,00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d,.]/g, ""))} />
            </Field>
          </div>
          {(campaigns.data ?? []).length > 0 && (() => {
            const value = parseMoney(amount);
            const tz = restaurant?.timezone || "America/Sao_Paulo";
            return (
              <fieldset className="mt-4">
                <legend className="label">Esta compra vale também (cartela de campanha)</legend>
                <div className="space-y-2">
                  {campaigns.data!.map((c) => {
                    const prob = campaignProblem(c, value && value > 0 ? value : null, new Date(), tz);
                    const off = prob === "campaign_not_today" || prob === "campaign_invalid";
                    const on = campaignId === c.id;
                    return (
                      <button key={c.id} type="button" aria-pressed={on} disabled={off} onClick={() => setCampaignId(on ? null : c.id)}
                        className={cn("flex w-full items-center justify-between gap-3 rounded-2xl p-3 text-left ring-1 disabled:opacity-50",
                          on ? "bg-brand-50 ring-brand-400" : "bg-white ring-ink-100")}>
                        <span className="min-w-0">
                          <span className="block font-semibold">{c.name}</span>
                          <span className="block text-xs text-ink-500">{off ? "Não vale hoje" : campaignConditions(c) || c.rule_text}</span>
                        </span>
                        <span className={cn("h-5 w-5 shrink-0 rounded-full border-2", on ? "border-brand-500 bg-brand-500" : "border-ink-200")} aria-hidden />
                      </button>
                    );
                  })}
                </div>
                {campaignId && campaigns.data!.find((c) => c.id === campaignId)?.min_amount != null && (
                  <p className="mt-2 text-xs text-ink-500">Informe o valor da venda: a cartela só vale acima do mínimo.</p>
                )}
              </fieldset>
            );
          })()}
          <div className="mt-4">
            <Field label="Observação (opcional)" htmlFor="nt"><input id="nt" className="input" maxLength={140} placeholder="Ex.: mesa 4" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <Button size="lg" className="mt-6 w-full" loading={busy} onClick={generate} icon={<Zap className="h-5 w-5" />}>
            Gerar QR de {plural(stamps, "selo", "selos")}
          </Button>
        </section>

        <section>
          <div className="ticket-wrap">
            <div className="ticket bg-white" style={{ ["--notch-y" as string]: "84px" }}>
              <div className="flex h-[84px] items-center justify-between px-6">
                <div>
                  <p className="text-sm text-ink-400">QR atual</p>
                  <p className="font-display text-xl font-bold">{qr ? `Vale ${plural(qr.stamps, "selo", "selos")}` : "Nenhum QR gerado"}</p>
                </div>
                {qr && qr.status === "active" && !expired && (
                  <div className="flex gap-1">
                    <button onClick={() => setFull(true)} className="grid h-11 w-11 place-items-center rounded-xl text-ink-500 hover:bg-ink-50" aria-label="Mostrar em tela cheia"><Expand className="h-5 w-5" /></button>
                    <button onClick={() => cancel(qr.id)} className="grid h-11 w-11 place-items-center rounded-xl text-red-600 hover:bg-red-50" aria-label="Cancelar QR"><X className="h-5 w-5" /></button>
                  </div>
                )}
              </div>
              <div className="mx-6 border-t-2 border-dashed border-ink-100" />
              <div className="min-h-[380px] p-6">
                {qr ? (
                  <>
                    {qrView}
                    {qr.status !== "active" || expired ? (
                      <Button variant="dark" className="mx-auto mt-2 flex" icon={<RefreshCw className="h-5 w-5" />} onClick={() => setQr(null)}>Nova venda</Button>
                    ) : null}
                  </>
                ) : (
                  <div className="grid h-[330px] place-items-center text-center text-ink-400">
                    <div>
                      <div className="mx-auto grid h-24 w-24 place-items-center rounded-3xl border-2 border-dashed border-ink-200"><Zap className="h-10 w-10 text-ink-300" /></div>
                      <p className="mt-4 max-w-[240px]">Escolha os selos e gere o QR para o cliente escanear.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <h2 className="px-5 pt-5 text-lg font-bold sm:px-6">QRs recentes</h2>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full min-w-[560px] text-sm">
            <thead className="text-left text-ink-400">
              <tr><th className="px-5 py-2 font-semibold sm:px-6">Criado</th><th className="px-3 py-2 font-semibold">Código</th><th className="px-3 py-2 text-right font-semibold">Selos</th><th className="px-3 py-2 text-right font-semibold">Valor</th><th className="px-3 py-2 font-semibold">Status</th><th className="px-3 py-2 font-semibold">Cliente</th>{isOwner && <th className="px-3 py-2 font-semibold">Gerado por</th>}<th /></tr>
            </thead>
            <tbody>
              {(recent.data?.rows ?? []).map((r) => {
                const st = r.status === "active" && new Date(r.expires_at) <= new Date() ? "expired" : r.status;
                return (
                  <tr key={r.id} className="border-t border-dashed border-ink-100">
                    <td className="whitespace-nowrap px-5 py-3 sm:px-6">{when(r.created_at)}</td>
                    <td className="px-3 py-3 font-mono">{r.short_code}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{r.stamps}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{r.amount ? brl(r.amount) : "—"}</td>
                    <td className="px-3 py-3"><Badge tone={STATUS[st].tone}>{STATUS[st].t}</Badge></td>
                    <td className="px-3 py-3">{r.used_by ? recent.data?.names[r.used_by] ?? "Cliente" : "—"}</td>
                    {isOwner && <td className="px-3 py-3">{r.counter_person_id ? recent.data?.people[r.counter_person_id] ?? "Pessoa removida" : !r.created_by || r.created_by === restaurant?.owner_id ? "Você" : recent.data?.names[r.created_by] ?? "Funcionário"}</td>}
                    <td className="px-3 py-3 text-right">{st === "active" && <button className="font-semibold text-red-600" onClick={() => cancel(r.id)}>Cancelar</button>}</td>
                  </tr>
                );
              })}
              {recent.data && recent.data.rows.length === 0 && (
                <tr><td colSpan={7} className="px-6 py-8 text-center text-ink-400">Nenhum QR gerado ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <AnimatePresence>
        {full && qr && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-white p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button onClick={() => setFull(false)} className="absolute right-4 top-4 grid h-12 w-12 place-items-center rounded-2xl bg-ink-100" aria-label="Fechar tela cheia"><X /></button>
            <div className="text-center">
              <p className="mb-4 font-display text-2xl font-bold">{restaurant?.name} · {plural(qr.stamps, "selo", "selos")}</p>
              {qrView}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  );
}
