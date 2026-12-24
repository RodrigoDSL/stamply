import { useState } from "react";
import { toast } from "sonner";
import { Check, CreditCard, ExternalLink } from "lucide-react";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { daysLeft, formatPrice, PLAN_FEATURES, type Sub } from "@/lib/billing";
import { techError } from "@/lib/errors";
import { functionError } from "@/lib/functions";
import { extraUnitsText } from "@/lib/units";
import { cn, shortDate } from "@/lib/format";
import { Badge, Button, Field, Page, PageHeader, Spinner } from "@/components/ui";
import { BillingBanner } from "@/components/BillingBanner";

type PlanRow = { id: "essencial" | "pro"; name: string; price_cents: number };

const STATE_LABEL: Record<Sub["state"], { text: string; tone: "brand" | "ok" | "warn" | "error" }> = {
  trialing: { text: "Teste grátis", tone: "brand" },
  active: { text: "Em dia", tone: "ok" },
  past_due: { text: "Pagamento em atraso", tone: "warn" },
  blocked: { text: "Bloqueado", tone: "error" }
};

async function billing(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("billing-checkout", { body });
  if (error) throw await functionError(error);
  if (!data?.ok) throw new Error(data?.message ?? "Não foi possível concluir.");
  return data as { ok: true; invoice_url?: string | null };
}

export default function Plan() {
  const sub = useLoad(() => rpc<Sub | null>("my_subscription"), []);
  const plans = useLoad(async () => {
    const { data, error } = await supabase.from("plans").select("id, name, price_cents").order("price_cents");
    if (error) throw error;
    return data as PlanRow[];
  }, []);
  const [doc, setDoc] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [payUrl, setPayUrl] = useState<string | null>(null);

  if (sub.loading || plans.loading) return <div className="grid h-[50svh] place-items-center"><Spinner /></div>;
  const s = sub.data;
  if (!s) return <Page><PageHeader title="Plano" /><p className="text-ink-500">Não foi possível carregar o plano desta loja.</p></Page>;

  const run = async (key: string, body: Record<string, unknown>, ok: string) => {
    setBusy(key);
    try {
      const r = await billing(body);
      toast.success(ok);
      setPayUrl(r.invoice_url ?? null);
      await sub.reload(true);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(null);
    }
  };

  const label = STATE_LABEL[s.state];
  return (
    <Page>
      <PageHeader title="Plano" subtitle="Sua assinatura do Stamply" />
      <BillingBanner key={s.state + s.has_subscription} />

      {/* link de verdade, e não janela aberta pelo código: o celular bloqueia janela aberta depois de uma espera */}
      {payUrl && (
        <section role="status" className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5">
          <p className="min-w-0 flex-1 font-medium text-brand-900">Sua fatura está pronta. O pagamento é feito na página do Asaas, por Pix, boleto ou cartão.</p>
          <a href={payUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-brand-500 px-5 font-semibold text-navy hover:bg-brand-400">
            Abrir página de pagamento <ExternalLink className="h-4 w-4" />
          </a>
        </section>
      )}

      <section className="mb-6 card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <CreditCard className="h-6 w-6 text-brand-500" />
          <h2 className="text-xl font-bold">Plano {s.plan_name}</h2>
          <Badge tone={label.tone}>{label.text}</Badge>
        </div>
        <p className="mt-2 text-ink-500">
          {s.state === "trialing" && s.trial_ends_at && <>Teste grátis com tudo liberado até {shortDate(s.trial_ends_at)} ({daysLeft(s.trial_ends_at)} {daysLeft(s.trial_ends_at) === 1 ? "dia" : "dias"}).</>}
          {s.state !== "trialing" && s.paid_until && <>Pago até {shortDate(s.paid_until)}.</>}
          {" "}Seus clientes nunca perdem selos nem prêmios, aconteça o que acontecer com o plano.
        </p>
        {extraUnitsText(s.units ?? 1) && <p className="mt-2 text-sm font-medium text-ink-700">{extraUnitsText(s.units ?? 1)}</p>}
        {!s.is_owner && <p className="mt-3 text-sm font-medium text-ink-600">Só o dono da loja gerencia o plano.</p>}
      </section>

      {s.is_owner && !s.has_subscription && (
        <div className="mb-6 max-w-sm">
          <Field label="CPF ou CNPJ de quem paga" htmlFor="doc" hint="Preencha para liberar os botões de assinar. Usado só na cobrança.">
            <input id="doc" className="input" inputMode="numeric" value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="000.000.000-00" />
          </Field>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {(plans.data ?? []).map((p) => {
          const current = s.plan === p.id && s.has_subscription;
          return (
            <article key={p.id} className={cn("flex flex-col card p-5 sm:p-6", current && "ring-2 ring-brand-500")}>
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="mt-1 text-3xl font-bold">{formatPrice(p.price_cents)}<span className="text-base font-medium text-ink-400">/mês</span></p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-ink-600">
                {PLAN_FEATURES[p.id].map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-brand-500" />{f}</li>)}
              </ul>
              {s.is_owner && (
                <div className="mt-5">
                  {current ? <Badge tone="ok">Seu plano</Badge>
                    : s.has_subscription
                      ? <Button variant="outline" loading={busy === p.id} onClick={() => run(p.id, { action: "change", plan: p.id }, `Plano trocado para ${p.name}.`)}>Trocar para {p.name}</Button>
                      : <Button loading={busy === p.id} disabled={!doc.trim()} onClick={() => run(p.id, { action: "subscribe", plan: p.id, document: doc }, "Assinatura criada. Agora é só pagar a fatura.")}>Assinar {p.name}</Button>}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {s.is_owner && s.has_subscription && (
        <div className="mt-8 flex flex-wrap gap-3">
          <Button variant="outline" loading={busy === "invoice"} onClick={() => run("invoice", { action: "invoice" }, "Fatura encontrada.")}>Ver fatura em aberto</Button>
          <Button variant="ghost" loading={busy === "cancel"} onClick={() => {
            if (confirm("Cancelar a assinatura? O painel continua liberado até o fim do período pago.")) {
              run("cancel", { action: "cancel" }, "Assinatura cancelada.");
            }
          }}>Cancelar assinatura</Button>
        </div>
      )}
    </Page>
  );
}
