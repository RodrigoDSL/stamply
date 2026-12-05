import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Pencil, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loadMenu } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { brl } from "@/lib/format";
import { removeMedia, uploadMedia } from "@/lib/media";
import type { MenuItem } from "@/lib/types";
import { Badge, Button, EmptyState, Field, Page, PageHeader, Sheet, Skeleton, Switch } from "@/components/ui";
import { Photo } from "@/components/Photo";

// price fica como texto no formulário para aceitar "12,90"; savedImage é a foto gravada no banco
type Draft = { id?: string; name: string; description: string; price: string; active: boolean; image_url: string | null; savedImage: string | null };
const empty: Draft = { name: "", description: "", price: "", active: true, image_url: null, savedImage: null };

/** "12,90", "12.90" ou "R$ 1.234,50" → número; null se inválido. */
function parsePrice(v: string): number | null {
  let t = v.replace(/[R$\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n <= 100000 ? n : null;
}

export default function Menu() {
  const { restaurant } = useAuth();
  const items = useLoad(() => loadMenu(restaurant!.id), [restaurant?.id]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const color = restaurant?.brand_color;

  // foto enviada nesta edição e ainda não salva
  const isPending = (d: Draft) => !!d.image_url && d.image_url !== d.savedImage;

  const edit = (m: MenuItem) =>
    setDraft({ id: m.id, name: m.name, description: m.description ?? "", price: m.price.toFixed(2).replace(".", ","), active: m.active, image_url: m.image_url, savedImage: m.image_url });

  const closeSheet = () => {
    if (draft && isPending(draft)) removeMedia(draft.image_url);
    setDraft(null);
  };

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !draft) return;
    setUploading(true);
    try {
      const url = await uploadMedia(file, restaurant!.id, "menu", draft.id ?? "novo", "fit");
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

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (draft.name.trim().length < 2) return toast.error("Dê um nome ao item.");
    const price = parsePrice(draft.price);
    if (price === null) return toast.error("Informe um preço válido, por exemplo 12,90.");
    const body = { name: draft.name.trim(), description: draft.description.trim() || null, price, active: draft.active, image_url: draft.image_url };
    setSaving(true);
    const { error } = draft.id
      ? await supabase.from("menu_items").update(body).eq("id", draft.id)
      : await supabase.from("menu_items").insert({ ...body, restaurant_id: restaurant!.id });
    setSaving(false);
    if (error) return toast.error(techError(error));
    toast.success(draft.id ? "Item atualizado." : "Item adicionado ao cardápio.");
    if (draft.savedImage && draft.savedImage !== draft.image_url) removeMedia(draft.savedImage);
    setDraft(null);
    items.reload(true);
  };

  const toggle = async (m: MenuItem) => {
    const { error } = await supabase.from("menu_items").update({ active: !m.active }).eq("id", m.id);
    if (error) return toast.error(techError(error));
    items.reload(true);
  };

  const remove = async (m: MenuItem) => {
    const { error } = await supabase.from("menu_items").delete().eq("id", m.id);
    if (error) return toast.error(techError(error));
    removeMedia(m.image_url);
    toast("Item removido do cardápio.");
    items.reload(true);
  };

  const list = items.data ?? [];

  return (
    <Page>
      <PageHeader title="Cardápio" subtitle="Os itens ativos aparecem na página da sua loja no app."
        actions={<Button icon={<Plus className="h-5 w-5" />} onClick={() => setDraft({ ...empty })}>Novo item</Button>} />

      {items.loading && !items.data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64" />)}</div>
      ) : list.length === 0 ? (
        <EmptyState icon={<UtensilsCrossed />} title="Cardápio vazio" text="Cadastre o primeiro item, com foto e preço."
          action={<Button onClick={() => setDraft({ ...empty })} icon={<Plus className="h-5 w-5" />}>Adicionar item</Button>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {list.map((m) => (
              <motion.li key={m.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}
                className={`card overflow-hidden ${m.active ? "" : "opacity-70"}`}>
                <div className="aspect-[4/3] bg-ink-50">
                  <Photo src={m.image_url} alt={m.name} color={color} className="h-full w-full object-cover" fallback={<UtensilsCrossed className="h-8 w-8" />} />
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-semibold">{m.name}</p>
                    <p className="shrink-0 font-display font-bold text-brand-600">{brl(m.price)}</p>
                  </div>
                  {m.description && <p className="line-clamp-2 text-sm text-ink-400">{m.description}</p>}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {m.active ? <Badge tone="ok">Ativo</Badge> : <Badge>Pausado</Badge>}
                    <div className="flex items-center gap-1">
                      <button onClick={() => toggle(m)} className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-ink-500 hover:bg-ink-50">{m.active ? "Pausar" : "Ativar"}</button>
                      <button onClick={() => edit(m)} className="grid h-10 w-10 place-items-center rounded-xl text-ink-500 hover:bg-ink-50" aria-label={`Editar ${m.name}`}><Pencil className="h-4 w-4" /></button>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <Sheet open={!!draft} onClose={closeSheet} title={draft?.id ? "Editar item" : "Novo item"}>
        {draft && (
          <form onSubmit={save} className="space-y-4">
            <div>
              <p className="label">Foto (opcional)</p>
              <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-ink-50">
                <Photo src={draft.image_url} alt="Foto do item" color={color} className="h-full w-full object-cover" fallback={<UtensilsCrossed className="h-8 w-8" />} />
              </div>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="soft" className="flex-1" loading={uploading} disabled={uploading} icon={<ImagePlus className="h-5 w-5" />}
                  onClick={() => photoInput.current?.click()}>{draft.image_url ? "Trocar foto" : "Enviar foto"}</Button>
                {draft.image_url && <Button type="button" variant="ghost" aria-label="Remover foto" disabled={uploading} onClick={clearPhoto}><Trash2 className="h-5 w-5" /></Button>}
              </div>
              <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
            </div>
            <Field label="Nome" htmlFor="mn"><input id="mn" className="input" maxLength={80} placeholder="Ex.: Cappuccino" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label="Descrição (opcional)" htmlFor="md"><textarea id="md" rows={2} className="input py-3" maxLength={300} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            <Field label="Preço (R$)" htmlFor="mp"><input id="mp" className="input" inputMode="decimal" placeholder="12,90" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></Field>
            <Switch id="ma" checked={draft.active} onChange={(v) => setDraft({ ...draft, active: v })} label="Visível no cardápio da loja" />
            <div className="flex gap-3 pt-2">
              {draft.id && (
                <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => { const m = list.find((x) => x.id === draft.id); if (m) { remove(m); closeSheet(); } }}>Excluir</Button>
              )}
              <Button type="submit" className="flex-1" loading={saving} disabled={uploading}>{draft.id ? "Salvar" : "Adicionar item"}</Button>
            </div>
          </form>
        )}
      </Sheet>
    </Page>
  );
}
