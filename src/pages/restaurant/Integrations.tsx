import { useState } from "react";
import { Link } from "react-router-dom";
import { Copy, KeyRound, PlugZap, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { ago, shortDate } from "@/lib/format";
import { curlExample, isValidWebhookUrl, WEBHOOK_EVENTS } from "@/lib/insights";
import { Badge, Button, EmptyState, Field, Page, PageHeader, Sheet, Skeleton, Switch } from "@/components/ui";

type ApiKey = { id: string; name: string; prefix: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
type Endpoint = { id: string; url: string; events: string[]; is_active: boolean; failures: number; created_at: string };
type Delivery = { id: string; endpoint_id: string; event: string; status: "pending" | "sent" | "failed"; attempts: number; response_code: number | null; last_error: string | null; created_at: string };

const FUNCTIONS_URL = `${(import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "") ?? ""}/functions/v1`;
const ERR: Record<string, string> = {
  plan_pro_required: "API e webhooks fazem parte do plano Pro.",
  too_many_keys: "Limite de 5 chaves ativas. Revogue uma antes de criar outra.",
  too_many_webhooks: "Limite de 5 webhooks.",
  invalid_url: "Use um endereço https público.",
  invalid_events: "Escolha pelo menos um evento."
};
const errText = (e: unknown) => {
  const m = (e as { message?: string })?.message ?? "";
  return ERR[m] ?? techError(e);
};

const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => toast.success("Copiado."), () => toast.error("Não foi possível copiar."));

/** Chaves de API e webhooks para ligar o Stamply ao PDV, ERP ou site da loja. */
export default function Integrations() {
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [keyName, setKeyName] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["stamp.earned", "reward.redeemed"]);

  const { data, loading, reload } = useLoad(async () => {
    const [k, w, d] = await Promise.all([
      supabase.from("api_keys").select("id, name, prefix, created_at, last_used_at, revoked_at").order("created_at", { ascending: false }),
      supabase.from("webhook_endpoints").select("id, url, events, is_active, failures, created_at").order("created_at"),
      supabase.from("webhook_deliveries").select("id, endpoint_id, event, status, attempts, response_code, last_error, created_at").order("created_at", { ascending: false }).limit(20)
    ]);
    for (const r of [k, w, d]) if (r.error) throw r.error;
    return { keys: (k.data ?? []) as ApiKey[], hooks: (w.data ?? []) as Endpoint[], deliveries: (d.data ?? []) as Delivery[] };
  }, []);

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    try { await fn(); reload(); } catch (e) { toast.error(errText(e)); } finally { setBusy(null); }
  };

  const createKey = () => act("key", async () => {
    const r = await rpc<{ ok: boolean; key?: string; error?: string }>("create_api_key", { p_name: keyName.trim() || "Integração" });
    if (!r.ok) throw new Error(r.error);
    setKeyName("");
    setSecret({ title: "Sua chave de API", value: r.key! });
  });

  const createHook = () => {
    if (!isValidWebhookUrl(url)) return toast.error(ERR.invalid_url);
    if (!events.length) return toast.error(ERR.invalid_events);
    return act("hook", async () => {
      const r = await rpc<{ ok: boolean; secret?: string; error?: string }>("create_webhook", { p_url: url.trim(), p_events: events });
      if (!r.ok) throw new Error(r.error);
      setUrl("");
      setSecret({ title: "Segredo de assinatura do webhook", value: r.secret! });
    });
  };

  const keys = data?.keys ?? [];
  const hooks = data?.hooks ?? [];
  return (
    <Page>
      <PageHeader title="Integrações" subtitle="Ligue o Stamply ao seu PDV, ERP ou site: gere QR de venda pelo sistema e receba avisos a cada selo e resgate." />

      <section aria-label="Chaves de API" className="card mb-5 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold"><KeyRound className="h-5 w-5" /> Chaves de API</h2>
        <p className="mb-4 text-sm text-ink-400">A chave aparece uma vez só. Guarde no sistema que vai usar e nunca coloque em página pública.</p>
        <div className="mb-4 flex flex-wrap gap-2">
          <input className="input min-w-[200px] flex-1" placeholder="Nome (ex.: PDV do balcão)" maxLength={60} value={keyName} onChange={(e) => setKeyName(e.target.value)} aria-label="Nome da chave" />
          <Button loading={busy === "key"} onClick={createKey}>Criar chave</Button>
        </div>
        {loading && !data ? <Skeleton className="h-12 w-full rounded-xl" /> : keys.length === 0 ? (
          <p className="text-sm text-ink-400">Nenhuma chave criada.</p>
        ) : (
          <ul className="divide-y divide-dashed divide-ink-100">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-[180px] flex-1">
                  <p className="font-semibold">{k.name} {k.revoked_at && <Badge tone="neutral">Revogada</Badge>}</p>
                  <p className="font-mono text-xs text-ink-400">{k.prefix}… · criada em {shortDate(k.created_at)} · {k.last_used_at ? `usada ${ago(k.last_used_at)}` : "nunca usada"}</p>
                </div>
                {!k.revoked_at && <Button size="sm" variant="ghost" disabled={busy === k.id} onClick={() => act(k.id, async () => { await rpc("revoke_api_key", { p_id: k.id }); toast.success("Chave revogada."); })}>Revogar</Button>}
              </li>
            ))}
          </ul>
        )}
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold">Como usar</summary>
          <p className="mt-2 text-ink-500">Gere um QR de venda pelo seu sistema e imprima no cupom (o campo <code>url</code> vira o QR):</p>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-head p-3 text-xs text-white">{curlExample(FUNCTIONS_URL)}</pre>
          <p className="mt-2 text-ink-500">Outras rotas: <code>GET /v1/me</code> e <code>GET /v1/customers?updated_since=…&amp;limit=100</code>. Limite de 120 chamadas por minuto. Contato do cliente só vem de quem aceitou receber ofertas.</p>
        </details>
      </section>

      <section aria-label="Webhooks" className="card mb-5 p-5">
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold"><Webhook className="h-5 w-5" /> Webhooks</h2>
        <p className="mb-4 text-sm text-ink-400">O Stamply envia um POST para o seu endereço a cada evento, com o cabeçalho <code>Stamply-Signature</code> (HMAC-SHA256 de <code>t.corpo</code>). Falhas são reenviadas por até 12 horas.</p>
        <Field label="Endereço (https)" htmlFor="wh-url">
          <input id="wh-url" className="input" placeholder="https://meusistema.com.br/stamply" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <fieldset className="my-3 flex flex-wrap gap-4">
          <legend className="sr-only">Eventos</legend>
          {Object.entries(WEBHOOK_EVENTS).map(([ev, label]) => (
            <label key={ev} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={events.includes(ev)} onChange={(e) => setEvents(e.target.checked ? [...events, ev] : events.filter((x) => x !== ev))} />
              {label} <code className="text-xs text-ink-400">{ev}</code>
            </label>
          ))}
        </fieldset>
        <Button loading={busy === "hook"} onClick={createHook}>Adicionar webhook</Button>

        {hooks.length > 0 && (
          <ul className="mt-4 divide-y divide-dashed divide-ink-100">
            {hooks.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-[200px] flex-1">
                  <p className="break-all font-mono text-sm">{h.url}</p>
                  <p className="text-xs text-ink-400">{h.events.map((e) => WEBHOOK_EVENTS[e] ?? e).join(" · ")}{h.failures > 0 && ` · ${h.failures} falhas seguidas`}</p>
                  {!h.is_active && h.failures >= 20 && <p className="text-xs text-red-600">Desligado depois de 20 falhas seguidas. Confira o endereço e ligue de novo.</p>}
                </div>
                <Switch id={`wh-${h.id}`} label="Ativo" checked={h.is_active} onChange={(v) => act(h.id, async () => { await rpc("set_webhook_active", { p_id: h.id, p_active: v }); })} />
                <Button size="sm" variant="soft" disabled={busy === h.id} onClick={() => act(h.id, async () => { await rpc("test_webhook", { p_id: h.id }); toast.success("Teste na fila. Chega em até 1 minuto."); })}>Testar</Button>
                <Button size="sm" variant="ghost" aria-label="Excluir webhook" disabled={busy === h.id} onClick={() => act(h.id, async () => { await rpc("delete_webhook", { p_id: h.id }); })}><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Últimos envios" className="card p-5">
        <h2 className="mb-3 font-display text-lg font-bold">Últimos envios</h2>
        {!data?.deliveries.length ? (
          <EmptyState icon={<PlugZap />} title="Nada enviado ainda" text="Os envios aparecem aqui assim que houver um webhook e um evento." />
        ) : (
          <ul className="space-y-2 text-sm">
            {data.deliveries.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2">
                <Badge tone={d.status === "sent" ? "ok" : d.status === "failed" ? "error" : "warn"}>{d.status === "sent" ? "Entregue" : d.status === "failed" ? "Falhou" : "Na fila"}</Badge>
                <code className="text-xs">{d.event}</code>
                <span className="text-ink-400">{ago(d.created_at)} · {d.attempts} {d.attempts === 1 ? "tentativa" : "tentativas"}{d.response_code ? ` · HTTP ${d.response_code}` : ""}{d.last_error && d.status !== "sent" ? ` · ${d.last_error}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-4 text-xs text-ink-400">API e webhooks fazem parte do plano Pro. <Link to="/restaurant/plano" className="font-semibold text-brand-600">Ver planos</Link></p>

      <Sheet open={!!secret} onClose={() => setSecret(null)} title={secret?.title}>
        <p className="mb-3 text-sm text-ink-500">Copie agora. Por segurança, não mostramos de novo.</p>
        <p className="mb-4 break-all rounded-xl bg-subtle p-3 font-mono text-sm">{secret?.value}</p>
        <Button className="w-full" icon={<Copy className="h-5 w-5" />} onClick={() => secret && copy(secret.value)}>Copiar</Button>
      </Sheet>
    </Page>
  );
}
