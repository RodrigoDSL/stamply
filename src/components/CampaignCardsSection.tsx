import { useState, type FormEvent } from "react";
import { useDraft } from "@/lib/useDraft";
import { Pencil, Plus, Stamp } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { parseMoney } from "@/lib/money";
import { dayIn, storeDayEnd, storeMidnight } from "@/lib/storeTime";
import { campaignConditions, campaignFormProblem, WEEKDAYS, type StampCampaign } from "@/lib/stampCampaigns";
import { Badge, Button, Field, LoadError, Sheet, Skeleton, Switch } from "@/components/ui";

type Draft = {
  id?: string; name: string; rule_text: string; min_amount: string; weekdays: number[] | null; starts: string; ends: string;
  goal: number; reward_name: string; reward_description: string; voucher_days: number; once: boolean; is_active: boolean;
};
const empty: Draft = {
  name: "", rule_text: "", min_amount: "", weekdays: null, starts: "", ends: "", goal: 10, reward_name: "",
  reward_description: "", voucher_days: 30, once: false, is_active: true
};

/** Lojista: cartelas de campanha (selo extra só para uma compra específica, com prêmio ao completar). */
export function CampaignCardsSection() {
  const { restaurant } = useAuth();
  const tz = restaurant?.timezone || "America/Sao_Paulo";
  const day = (iso: string | null) => (iso ? dayIn(iso, tz) : "");
  const list = useLoad(async () => {
    const { data, error } = await supabase.from("stamp_campaigns").select("*").eq("restaurant_id", restaurant!.id).order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as StampCampaign[];
  }, [restaurant?.id]);
  // rascunho da cartela aberta sobrevive a trocar de aba ou recarregar; sai ao salvar ou fechar
  const [d, setD] = useDraft<Draft | null>("cartela", null);
  const [busy, setBusy] = useState(false);

  const edit = (c: StampCampaign) => setD({
    id: c.id, name: c.name, rule_text: c.rule_text, min_amount: c.min_amount != null ? String(c.min_amount).replace(".", ",") : "",
    weekdays: c.weekdays, starts: day(c.starts_at), ends: day(c.ends_at), goal: c.goal, reward_name: c.reward_name,
    reward_description: c.reward_description ?? "", voucher_days: c.voucher_days, once: c.max_per_customer === 1, is_active: c.is_active
  });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!d) return;
    const min = d.min_amount.trim() ? parseMoney(d.min_amount) : null;
    if (d.min_amount.trim() && min === null) return toast.error("Confira o valor mínimo, por exemplo 50,00.");
    // datas: começo do dia de início e fim do dia final, no horário da loja
    const starts_at = d.starts ? storeMidnight(d.starts, tz).toISOString() : null;
    const ends_at = d.ends ? storeDayEnd(d.ends, tz).toISOString() : null;
    const row = {
      name: d.name.trim(), rule_text: d.rule_text.trim(), min_amount: min, weekdays: d.weekdays, starts_at, ends_at, goal: d.goal,
      reward_name: d.reward_name.trim(), reward_description: d.reward_description.trim() || null, voucher_days: d.voucher_days,
      max_per_customer: d.once ? 1 : null, is_active: d.is_active
    };
    const problem = campaignFormProblem(row);
    if (problem) return toast.error(problem);
    setBusy(true);
    const { error } = d.id
      ? await supabase.from("stamp_campaigns").update(row).eq("id", d.id)
      : await supabase.from("stamp_campaigns").insert({ ...row, restaurant_id: restaurant!.id });
    setBusy(false);
    if (error) return toast.error(techError(error));
    toast.success(d.id ? "Cartela salva." : "Cartela criada. O caixa já pode marcar as compras.");
    setD(null);
    list.reload(true);
  };

  const toggleDay = (n: number) => {
    if (!d) return;
    const cur = d.weekdays ?? [];
    const next = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort();
    setD({ ...d, weekdays: next });
  };

  return (
    <section className="mt-8" aria-labelledby="cc-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="cc-title" className="flex items-center gap-2 text-lg font-bold"><Stamp className="h-5 w-5 text-brand-500" /> Cartelas de campanha</h2>
          <p className="text-sm text-ink-500">Selo extra só para uma compra específica (acima de um valor, um produto, um dia). Ao completar, o cliente ganha o prêmio na hora. O selo normal continua igual.</p>
        </div>
        <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setD({ ...empty })}>Nova cartela</Button>
      </div>

      {list.error && !list.data ? (
        <LoadError onRetry={() => list.reload()} />
      ) : list.loading && !list.data ? (
        <Skeleton className="h-16" />
      ) : (list.data ?? []).length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm text-ink-500 ring-1 ring-ink-100">Nenhuma cartela de campanha. Exemplo: "a cada 10 compras acima de R$50, ganhe uma pizza grátis".</p>
      ) : (
        <ul className="space-y-3">
          {list.data!.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-100">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">{c.name} {!c.is_active && <Badge>Pausada</Badge>}</p>
                <p className="text-sm text-ink-500">{c.goal} selos = {c.reward_name}{c.max_per_customer === 1 ? " · uma vez por cliente" : ""}</p>
                {campaignConditions(c) && <p className="text-xs text-ink-400">{campaignConditions(c)}</p>}
              </div>
              <Button variant="ghost" size="sm" aria-label={`Editar ${c.name}`} onClick={() => edit(c)}><Pencil className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!d} onClose={() => setD(null)} title={d?.id ? "Editar cartela" : "Nova cartela de campanha"}>
        {d && (
          <form onSubmit={save} className="space-y-4">
            <Field label="Nome" htmlFor="cc-n"><input id="cc-n" className="input" maxLength={60} placeholder="Ex.: Compras acima de R$50" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Regra que o cliente lê" htmlFor="cc-r"><input id="cc-r" className="input" maxLength={200} placeholder="Ex.: 1 selo a cada compra acima de R$50" value={d.rule_text} onChange={(e) => setD({ ...d, rule_text: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Meta (selos)" htmlFor="cc-g"><input id="cc-g" type="number" min={2} max={50} className="input" value={d.goal} onChange={(e) => setD({ ...d, goal: Math.round(Number(e.target.value) || 0) })} /></Field>
              <Field label="Valor mínimo (opcional)" htmlFor="cc-m" hint="O caixa informa o valor da venda"><input id="cc-m" className="input" inputMode="decimal" placeholder="R$ 0,00" value={d.min_amount} onChange={(e) => setD({ ...d, min_amount: e.target.value.replace(/[^\d,.]/g, "") })} /></Field>
            </div>
            <Field label="Prêmio ao completar" htmlFor="cc-p"><input id="cc-p" className="input" maxLength={80} placeholder="Ex.: Pizza grátis" value={d.reward_name} onChange={(e) => setD({ ...d, reward_name: e.target.value })} /></Field>
            <Field label="Detalhes do prêmio (opcional)" htmlFor="cc-pd"><input id="cc-pd" className="input" maxLength={300} value={d.reward_description} onChange={(e) => setD({ ...d, reward_description: e.target.value })} /></Field>

            <fieldset>
              <legend className="label">Dias que valem</legend>
              <Switch id="cc-all" checked={d.weekdays === null} onChange={(v) => setD({ ...d, weekdays: v ? null : [new Date().getDay()] })} label="Todos os dias" />
              {d.weekdays !== null && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {WEEKDAYS.map((w, i) => (
                    <button key={w} type="button" aria-pressed={d.weekdays!.includes(i)} onClick={() => toggleDay(i)}
                      className={`min-h-[40px] min-w-[52px] rounded-xl px-3 text-sm font-semibold ${d.weekdays!.includes(i) ? "bg-ink-800 text-white" : "bg-ink-50 text-ink-600 ring-1 ring-ink-100"}`}>{w}</button>
                  ))}
                </div>
              )}
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Começa em (opcional)" htmlFor="cc-s"><input id="cc-s" type="date" className="input" value={d.starts} onChange={(e) => setD({ ...d, starts: e.target.value })} /></Field>
              <Field label="Termina em (opcional)" htmlFor="cc-e"><input id="cc-e" type="date" className="input" value={d.ends} onChange={(e) => setD({ ...d, ends: e.target.value })} /></Field>
            </div>
            <Field label="Validade do vale (dias)" htmlFor="cc-v"><input id="cc-v" type="number" min={1} max={180} className="input" value={d.voucher_days} onChange={(e) => setD({ ...d, voucher_days: Math.round(Number(e.target.value) || 0) })} /></Field>
            <Switch id="cc-once" checked={d.once} onChange={(v) => setD({ ...d, once: v })} label="Prêmio só uma vez por cliente" />
            <Switch id="cc-on" checked={d.is_active} onChange={(v) => setD({ ...d, is_active: v })} label="Cartela ativa" />
            <Button type="submit" className="w-full" loading={busy}>{d.id ? "Salvar" : "Criar cartela"}</Button>
          </form>
        )}
      </Sheet>
    </section>
  );
}
