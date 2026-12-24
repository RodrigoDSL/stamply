import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useDraft } from "@/lib/useDraft";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Gift, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loadProgram, loadRewards } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { faltam, plural } from "@/lib/format";
import { cardGoal, overCard } from "@/lib/cardGoal";
import { removeMedia, uploadMedia } from "@/lib/media";
import type { Program, Reward } from "@/lib/types";
import { Badge, Button, EmptyState, Field, LoadError, Page, PageHeader, Sheet, Skeleton, Switch } from "@/components/ui";
import { StampGrid } from "@/components/StampGrid";
import { TicketCard } from "@/components/Ticket";
import { Photo } from "@/components/Photo";
import { CampaignCardsSection } from "@/components/CampaignCardsSection";

// image_url: foto atual no formulário; savedImage: a que está gravada no banco (para limpar arquivos não usados)
type Draft = { id?: string; name: string; description: string; stamps_cost: number; stock: string; daily: string; perCustomer: string; is_active: boolean; image_url: string | null; savedImage: string | null };
const empty: Draft = { name: "", description: "", stamps_cost: 10, stock: "", daily: "", perCustomer: "", is_active: true, image_url: null, savedImage: null };

export default function Rewards() {
  const { restaurant } = useAuth();
  const prog = useLoad(() => loadProgram(restaurant!.id), [restaurant?.id]);
  const rewards = useLoad(() => (prog.data ? loadRewards(prog.data.id) : Promise.resolve([] as Reward[])), [prog.data?.id]);
  const [p, setP] = useState<Program | null>(null);
  const [savingP, setSavingP] = useState(false);
  // rascunho da recompensa aberta sobrevive a trocar de aba ou recarregar; sai ao salvar ou fechar
  const [draft, setDraft] = useDraft<Draft | null>("recompensa", null);
  const [savingR, setSavingR] = useState(false);
  const [preview, setPreview] = useState(3);
  const [uploading, setUploading] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (prog.data) setP(prog.data);
  }, [prog.data]);

  const saveProgram = async (e: FormEvent) => {
    e.preventDefault();
    if (!p) return;
    if (p.stamps_required < 1 || p.stamps_required > 100) return toast.error("A cartela deve ter entre 1 e 100 selos.");
    setSavingP(true);
    const { error } = await supabase.from("loyalty_programs").update({
      name: p.name.trim() || "Programa Principal", description: p.description?.trim() || null, stamps_required: p.stamps_required, is_active: p.is_active,
      // só envia a validade se o banco já tem a coluna (veio na leitura)
      ...(p.stamps_expire_months !== undefined ? { stamps_expire_months: p.stamps_expire_months } : {})
    }).eq("id", p.id);
    setSavingP(false);
    if (error) return toast.error(techError(error));
    toast.success("Programa salvo.");
    prog.reload(true);
  };

  const saveReward = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !p) return;
    if (draft.name.trim().length < 2) return toast.error("Dê um nome à recompensa.");
    if (draft.stamps_cost < 1 || draft.stamps_cost > 500) return toast.error("O custo deve ficar entre 1 e 500 selos.");
    const stock = draft.stock.trim() === "" ? null : Math.max(0, Math.round(Number(draft.stock)));
    const daily_limit = draft.daily.trim() === "" ? null : Math.round(Number(draft.daily));
    const customer_daily_limit = draft.perCustomer.trim() === "" ? null : Math.round(Number(draft.perCustomer));
    if (daily_limit !== null && !(daily_limit >= 1 && daily_limit <= 10000)) return toast.error("O limite por dia deve ficar entre 1 e 10.000, ou vazio.");
    if (customer_daily_limit !== null && !(customer_daily_limit >= 1 && customer_daily_limit <= 100)) return toast.error("O limite por cliente deve ficar entre 1 e 100, ou vazio.");
    const body = { name: draft.name.trim(), description: draft.description.trim() || null, stamps_cost: Math.round(draft.stamps_cost), stock, daily_limit, customer_daily_limit, is_active: draft.is_active, image_url: draft.image_url };
    setSavingR(true);
    const { error } = draft.id
      ? await supabase.from("rewards").update(body).eq("id", draft.id)
      : await supabase.from("rewards").insert({ ...body, restaurant_id: restaurant!.id, program_id: p.id, sort_order: (rewards.data?.length ?? 0) + 1 });
    setSavingR(false);
    if (error) return toast.error(techError(error));
    toast.success(draft.id ? "Recompensa atualizada." : "Recompensa criada.");
    if (draft.savedImage && draft.savedImage !== draft.image_url) removeMedia(draft.savedImage);
    setDraft(null);
    rewards.reload(true);
  };

  // foto enviada nesta edição e ainda não salva
  const isPending = (d: Draft) => !!d.image_url && d.image_url !== d.savedImage;

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !draft) return;
    setUploading(true);
    try {
      const url = await uploadMedia(file, restaurant!.id, "rewards", draft.id ?? "nova", "fit");
      if (isPending(draft)) removeMedia(draft.image_url);
      setDraft((d) => (d ? { ...d, image_url: url } : d));
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setUploading(false);
    }
  };

  const clearPhoto = () => {
    if (!draft) return;
    if (isPending(draft)) removeMedia(draft.image_url);
    setDraft({ ...draft, image_url: null });
  };

  const closeSheet = () => {
    if (draft && isPending(draft)) removeMedia(draft.image_url);
    setDraft(null);
  };

  const toggle = async (r: Reward) => {
    const { error } = await supabase.from("rewards").update({ is_active: !r.is_active }).eq("id", r.id);
    if (error) return toast.error(techError(error));
    rewards.reload(true);
  };

  const remove = async (r: Reward) => {
    // resgates antigos guardam o nome da recompensa, então o histórico continua íntegro
    const { error } = await supabase.from("rewards").delete().eq("id", r.id);
    if (error) return toast.error(techError(error));
    removeMedia(r.image_url);
    toast("Recompensa removida.");
    rewards.reload(true);
  };

  // prévia: a mesma cartela que o cliente vê no app e na carteira (cardGoal)
  const activeRewards = (rewards.data ?? []).filter((r) => r.is_active);
  const previewMax = Math.max(1, p?.stamps_required ?? 1, ...activeRewards.map((r) => r.stamps_cost));
  const shown = Math.min(preview, previewMax);
  const card = cardGoal(activeRewards, shown, p?.stamps_required);
  const tooBig = p ? overCard(activeRewards, p.stamps_required) : [];
  const biggest = Math.max(0, ...tooBig.map((r) => r.stamps_cost));

  if (prog.error && !prog.data) {
    return (
      <Page>
        <PageHeader title="Recompensas" />
        <LoadError onRetry={() => prog.reload()} />
      </Page>
    );
  }

  // unidade extra: o programa é da marca e é editado na unidade principal
  if (prog.data && prog.data.restaurant_id !== restaurant?.id) {
    return (
      <Page>
        <PageHeader title="Recompensas" subtitle="Valem para todas as unidades da marca." />
        <div className="card p-5 sm:p-6">
          <p className="font-semibold">As recompensas e a cartela são as mesmas em todas as unidades.</p>
          <p className="mt-1 text-sm text-ink-500">Para editar, troque para a unidade principal no seletor do topo.</p>
          <ul className="mt-4 space-y-1 text-sm text-ink-600">
            {(rewards.data ?? []).map((r) => <li key={r.id}>{plural(r.stamps_cost, "selo", "selos")} · {r.name}</li>)}
          </ul>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader title="Recompensas" subtitle="Configure a cartela e o que o cliente ganha: X selos = prêmio Y."
        actions={<Button icon={<Plus className="h-5 w-5" />} onClick={() => setDraft({ ...empty, stamps_cost: p?.stamps_required ?? 10 })} disabled={!p}>Nova recompensa</Button>} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="space-y-6">
          {!p ? (
            <Skeleton className="h-[420px]" />
          ) : (
            <form onSubmit={saveProgram} className="card space-y-4 p-5 sm:p-6">
              <h2 className="text-lg font-bold">Programa de fidelidade</h2>
              <Field label="Nome do programa" htmlFor="pn"><input id="pn" className="input" maxLength={60} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
              <Field label="Selos na cartela" htmlFor="ps" hint="Quantos espaços o cliente vê no cartão, no app e na carteira do celular.">
                <input id="ps" type="number" min={1} max={100} className="input" value={p.stamps_required} onChange={(e) => setP({ ...p, stamps_required: Math.round(Number(e.target.value) || 0) })} />
              </Field>
              <Field label="Regras para o cliente" htmlFor="pd"><textarea id="pd" rows={3} className="input py-3" maxLength={400} placeholder="Ex.: 1 selo a cada café. Selos não expiram." value={p.description ?? ""} onChange={(e) => setP({ ...p, description: e.target.value })} /></Field>
              {p.stamps_expire_months !== undefined && (
                <Field label="Validade dos selos" htmlFor="pv" hint="O cliente recebe um aviso 7 dias antes. Qualquer visita renova a validade.">
                  <select id="pv" className="input" value={p.stamps_expire_months ?? ""}
                    onChange={(e) => setP({ ...p, stamps_expire_months: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Nunca vencem</option>
                    {[3, 6, 9, 12, 18, 24].map((n) => <option key={n} value={n}>Vencem após {n} meses sem visita</option>)}
                  </select>
                </Field>
              )}
              <Switch id="pa" checked={p.is_active} onChange={(v) => setP({ ...p, is_active: v })} label="Programa ativo (pausar bloqueia novos QRs)" />
              <Button type="submit" loading={savingP} className="w-full">Salvar programa</Button>
            </form>
          )}

          {p && tooBig.length > 0 && (
            <div role="alert" className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
              <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
              <p>
                {tooBig.length === 1 ? <><b>{tooBig[0].name}</b> custa {plural(tooBig[0].stamps_cost, "selo", "selos")}</> : <><b>{tooBig.length} recompensas</b> custam até {biggest} selos</>}
                , mas a cartela tem só {plural(p.stamps_required, "espaço", "espaços")}. O cliente enche o cartão antes de ganhar o prêmio. Aumente "Selos na cartela" para {biggest} ou diminua o custo.
              </p>
            </div>
          )}

          {p && !rewards.loading && (
            <TicketCard
              tone="ink"
              header={<div className="flex w-full items-center justify-between"><div><p className="text-sm text-white/60">Prévia do cartão</p><p className="font-display text-xl font-bold text-white">{restaurant?.name}</p></div><span className="font-display text-2xl font-bold text-brand-300">{shown > card.goal ? shown : `${shown}/${card.goal}`}</span></div>}
            >
              <StampGrid total={card.goal} filled={shown} color={restaurant?.brand_color} dark />
              <input type="range" min={0} max={previewMax} value={shown} onChange={(e) => setPreview(Number(e.target.value))}
                className="mt-5 w-full accent-brand-500" aria-label="Simular selos" />
              <p className="mt-2 text-sm text-white/75" aria-live="polite">
                {card.next ? `${faltam(card.missing)} para ${card.next.name}` : card.allUnlocked ? "Todos os prêmios liberados" : "Crie uma recompensa para o cliente ver o prêmio"}
              </p>
            </TicketCard>
          )}
        </section>

        <section>
          {rewards.loading && !rewards.data?.length ? (
            <ul className="space-y-3" aria-busy="true" aria-label="Carregando recompensas">
              {[0, 1, 2].map((i) => (
                <li key={i} className="ticket-wrap">
                  <div className="ticket flex items-center gap-4 bg-white p-4" style={{ ["--notch" as string]: "10px" }}>
                    <Skeleton className="h-16 w-16 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-2 border-l-2 border-dashed border-ink-100 pl-4">
                      <Skeleton className="h-4 w-2/5 rounded-lg" />
                      <Skeleton className="h-3.5 w-3/5 rounded-lg" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                  </div>
                </li>
              ))}
            </ul>
          ) : rewards.error && !rewards.data?.length ? (
            <LoadError onRetry={() => rewards.reload()} />
          ) : (rewards.data ?? []).length === 0 ? (
            <EmptyState icon={<Gift />} title="Nenhuma recompensa" text="Crie a primeira: por exemplo, 10 selos = 1 café grátis." action={<Button onClick={() => setDraft({ ...empty })} icon={<Plus className="h-5 w-5" />}>Criar recompensa</Button>} />
          ) : (
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {(rewards.data ?? []).map((r) => (
                  <motion.li key={r.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }}>
                    <div className="ticket-wrap">
                      <div className="ticket flex items-center gap-4 bg-white p-4" style={{ ["--notch" as string]: "10px" }}>
                        <div className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl font-display ${r.is_active ? "bg-brand-500 text-white" : "bg-ink-100 text-ink-400"}`}>
                          <div className="text-center leading-none"><p className="text-2xl font-extrabold">{r.stamps_cost}</p><p className="text-[10px] font-semibold uppercase">{r.stamps_cost === 1 ? "selo" : "selos"}</p></div>
                        </div>
                        {r.image_url && (
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-ink-50">
                            <Photo src={r.image_url} alt={`Foto ${r.name}`} color={restaurant?.brand_color} className="h-full w-full object-cover" fallback={<Gift className="h-6 w-6" />} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 border-l-2 border-dashed border-ink-100 pl-4">
                          <p className="truncate font-semibold">{r.name}</p>
                          <p className="truncate text-sm text-ink-400">{r.description || plural(r.stamps_cost, "selo", "selos")}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {r.is_active ? <Badge tone="ok">Ativa</Badge> : <Badge>Pausada</Badge>}
                            {tooBig.includes(r) && <Badge tone="warn">Maior que a cartela</Badge>}
                            {r.stock !== null && <Badge tone={r.stock === 0 ? "error" : "neutral"}>{r.stock === 0 ? "Esgotada" : `${r.stock} em estoque`}</Badge>}
                            {r.daily_limit != null && <Badge>Até {r.daily_limit}/dia</Badge>}
                            {r.customer_daily_limit != null && <Badge>{r.customer_daily_limit === 1 ? "1 por cliente/dia" : `${r.customer_daily_limit} por cliente/dia`}</Badge>}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button onClick={() => toggle(r)} className="hidden min-h-[40px] rounded-xl px-3 text-sm font-semibold text-ink-500 hover:bg-ink-50 sm:block">{r.is_active ? "Pausar" : "Ativar"}</button>
                          <button onClick={() => setDraft({ id: r.id, name: r.name, description: r.description ?? "", stamps_cost: r.stamps_cost, stock: r.stock === null ? "" : String(r.stock), daily: r.daily_limit == null ? "" : String(r.daily_limit), perCustomer: r.customer_daily_limit == null ? "" : String(r.customer_daily_limit), is_active: r.is_active, image_url: r.image_url ?? null, savedImage: r.image_url ?? null })}
                            className="grid h-10 w-10 place-items-center rounded-xl text-ink-500 hover:bg-ink-50" aria-label={`Editar ${r.name}`}><Pencil className="h-4 w-4" /></button>
                        </div>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>
      </div>

      <CampaignCardsSection />

      <Sheet open={!!draft} onClose={closeSheet} title={draft?.id ? "Editar recompensa" : "Nova recompensa"}>
        {draft && (
          <form onSubmit={saveReward} className="space-y-4">
            <Field label="Nome" htmlFor="rn"><input id="rn" className="input" maxLength={80} autoFocus placeholder="Ex.: Café espresso grátis" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Descrição (opcional)" htmlFor="rd"><input id="rd" className="input" maxLength={160} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Custo em selos" htmlFor="rc"><input id="rc" type="number" min={1} max={500} className="input" value={draft.stamps_cost} onChange={(e) => setDraft({ ...draft, stamps_cost: Number(e.target.value) })} /></Field>
              <Field label="Estoque" htmlFor="rs" hint="Vazio = ilimitado"><input id="rs" type="number" min={0} className="input" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Resgates por dia" htmlFor="rl" hint="Todos os clientes. Vazio = sem limite"><input id="rl" type="number" min={1} max={10000} className="input" value={draft.daily} onChange={(e) => setDraft({ ...draft, daily: e.target.value })} /></Field>
              <Field label="Por cliente, por dia" htmlFor="rp" hint="Vazio = sem limite"><input id="rp" type="number" min={1} max={100} className="input" value={draft.perCustomer} onChange={(e) => setDraft({ ...draft, perCustomer: e.target.value })} /></Field>
            </div>
            <div>
              <p className="label">Foto do prêmio (opcional)</p>
              <div className="flex items-center gap-3">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-ink-50">
                  <Photo src={draft.image_url} alt="Foto do prêmio" color={restaurant?.brand_color} className="h-full w-full object-cover" fallback={<Gift className="h-7 w-7" />} />
                </div>
                <Button type="button" variant="soft" className="flex-1" loading={uploading} disabled={uploading} icon={<ImagePlus className="h-5 w-5" />}
                  onClick={() => photoInput.current?.click()}>{draft.image_url ? "Trocar foto" : "Enviar foto"}</Button>
                {draft.image_url && <Button type="button" variant="ghost" aria-label="Remover foto" disabled={uploading} onClick={clearPhoto}><Trash2 className="h-5 w-5" /></Button>}
              </div>
              <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
            </div>
            <Switch id="ra" checked={draft.is_active} onChange={(v) => setDraft({ ...draft, is_active: v })} label="Disponível para resgate" />
            <div className="flex gap-3 pt-2">
              {draft.id && (
                <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => { const r = rewards.data?.find((x) => x.id === draft.id); if (r && window.confirm(`Excluir "${r.name}"? Os resgates já feitos continuam no histórico. Para só esconder, use Pausar.`)) { remove(r); closeSheet(); } }}>Excluir</Button>
              )}
              <Button type="submit" className="flex-1" loading={savingR} disabled={uploading}>{draft.id ? "Salvar" : "Criar recompensa"}</Button>
            </div>
          </form>
        )}
      </Sheet>
    </Page>
  );
}
