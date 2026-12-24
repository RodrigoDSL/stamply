import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Eye, Copy, ImagePlus, KeyRound, LogOut, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { APP_URL, appUrlFromEnv, CATEGORIES, looksLikePreview, TIMEZONES } from "@/lib/config";
import { categoryLabel } from "@/lib/categories";
import { techError } from "@/lib/errors";
import type { Restaurant } from "@/lib/types";
import { mergeEdits } from "@/lib/mergeEdits";
import { copyToAllDays, editDay } from "@/lib/openingEdit";
import { resizeImage } from "@/lib/image";
import { formatCep, geocodeAddress, lookupCep, onlyDigits } from "@/lib/geo";
import { DAY_LONG, scheduleLabel, WEEK_DISPLAY, type OpeningSchedule, type Weekday } from "@/lib/openStatus";
import { Photo } from "@/components/Photo";
import { InstallApp } from "@/components/InstallApp";
import { isStandalone } from "@/lib/push";
import { StoreProfileCard } from "@/components/StoreProfileCard";
import { Button, Field, Page, PageHeader, Sheet, StoreAvatar, Switch } from "@/components/ui";
import { UnitsSection } from "@/components/UnitsSection";

const BUCKET = "restaurant-media";
type MediaKind = "logo" | "cover";
const MEDIA_COLUMN = { logo: "logo_url", cover: "cover_url" } as const;

/** Caminho dentro do bucket a partir da URL pública (para apagar o arquivo antigo). */
function storagePath(url?: string | null) {
  const marker = `/object/public/${BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length).split("?")[0]) : null;
}

const EMPTY_WEEK: OpeningSchedule = { sun: null, mon: null, tue: null, wed: null, thu: null, fri: null, sat: null };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Primeiro dia com horário incompleto ou igual na abertura e no fechamento; null se tudo certo. */
function scheduleProblem(s: OpeningSchedule | null | undefined): string | null {
  if (!s) return null;
  for (const d of WEEK_DISPLAY) {
    const h = s[d];
    if (!h) continue;
    if (!TIME_RE.test(h.open) || !TIME_RE.test(h.close)) return `${DAY_LONG[d]}: preencha abertura e fechamento.`;
    if (h.open === h.close) return `${DAY_LONG[d]}: abertura e fechamento não podem ser iguais.`;
  }
  return null;
}

const COLORS = ["#FF7A00", "#E4572E", "#C2185B", "#7B3FA0", "#1F6FB2", "#0E8C7F", "#2E7D32", "#8A5A2B", "#1F2A44"];

export default function Settings() {
  const { restaurant, user, role, refresh, signOut } = useAuth();
  const isOwner = role === "restaurant";
  const nav = useNavigate();
  const [r, setR] = useState<Restaurant | null>(restaurant);
  const [busy, setBusy] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [uploading, setUploading] = useState<MediaKind | null>(null);
  const [cepBusy, setCepBusy] = useState(false);
  const [cepMsg, setCepMsg] = useState<string | null>(null);
  const [uf, setUf] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  // a loja recarrega depois de trocar logo ou capa: o que foi digitado e ainda não foi salvo continua no formulário
  const loaded = useRef(restaurant);
  useEffect(() => {
    const before = loaded.current;
    loaded.current = restaurant;
    setR((cur) => restaurant && mergeEdits(cur, before, restaurant));
  }, [restaurant]);
  if (!r) return null;

  const set = <K extends keyof Restaurant>(k: K, v: Restaurant[K]) => setR({ ...r, [k]: v });
  const publicLink = `${APP_URL}/loja/${r.slug}`;
  const urlOk = appUrlFromEnv && !looksLikePreview(APP_URL);

  // Ao sair do campo CEP: busca no ViaCEP e preenche rua, bairro e cidade
  const fillFromCep = async () => {
    const cep = onlyDigits(r.cep ?? "");
    setCepMsg(null);
    if (!cep) return;
    if (cep.length !== 8) return setCepMsg("O CEP precisa ter 8 dígitos.");
    if (cep === restaurant?.cep && r.address) return; // nada mudou
    setCepBusy(true);
    try {
      const info = await lookupCep(cep);
      if (!info) return setCepMsg("CEP não encontrado. Confira os números.");
      setUf(info.uf);
      setR((cur) => cur && {
        ...cur,
        cep,
        address: info.street ? `${info.street}${info.district ? ` – ${info.district}` : ""}` : cur.address,
        city: info.city || cur.city
      });
      setCepMsg(info.street ? "Endereço preenchido. Inclua o número depois do nome da rua." : "CEP geral da cidade: digite a rua e o número.");
    } catch (err) {
      setCepMsg(techError(err));
    } finally {
      setCepBusy(false);
    }
  };

  /** Geocodifica quando CEP, endereço ou cidade mudaram (ou ainda não há coordenada). */
  const locate = async () => {
    const cep = onlyDigits(r.cep ?? "") || null;
    const changed = cep !== (restaurant?.cep ?? null) || (r.address ?? "") !== (restaurant?.address ?? "") || (r.city ?? "") !== (restaurant?.city ?? "");
    const hasPoint = restaurant?.latitude != null && restaurant?.longitude != null;
    if (!changed && hasPoint) return { cep, latitude: restaurant!.latitude!, longitude: restaurant!.longitude!, note: null as string | null };
    if (!cep && !r.city?.trim()) return { cep, latitude: null, longitude: null, note: null };
    try {
      const state = uf || (cep ? (await lookupCep(cep))?.uf ?? "" : "");
      const street = r.address?.split(" – ")[0]?.trim();
      const hit = await geocodeAddress({ street, city: r.city, uf: state, cep });
      if (!hit) return { cep, latitude: null, longitude: null, note: "Não encontramos o endereço no mapa. A loja não vai aparecer na busca por distância." };
      const note = hit.precision === "city" ? "Localização aproximada (só a cidade). Confira rua e CEP para aparecer na distância certa." : null;
      return { cep, latitude: hit.point.lat, longitude: hit.point.lng, note };
    } catch (err) {
      // sem mapa agora: mantém a coordenada anterior se o endereço não mudou
      return { cep, latitude: changed ? null : restaurant?.latitude ?? null, longitude: changed ? null : restaurant?.longitude ?? null, note: techError(err) };
    }
  };

  // Horário estruturado: o primeiro toque cria a semana inteira (todos os dias fechados)
  const setDay = (day: Weekday, v: { open: string; close: string } | null) =>
    set("opening_schedule", { ...EMPTY_WEEK, ...(r.opening_schedule ?? {}), [day]: v });

  const firstOpen = WEEK_DISPLAY.find((d) => r.opening_schedule?.[d]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (r.name.trim().length < 2) return toast.error("Informe o nome da loja.");
    const problem = scheduleProblem(r.opening_schedule);
    if (problem) return toast.error(problem);
    const cepDigits = onlyDigits(r.cep ?? "");
    if (cepDigits && cepDigits.length !== 8) return toast.error("O CEP precisa ter 8 dígitos.");
    const google = r.google_review_url?.trim() || null;
    if (google && !/^https:\/\/\S+$/.test(google)) return toast.error("O link do Google precisa começar com https://");
    if (r.card_daily_visits !== undefined && !(r.card_daily_visits >= 1 && r.card_daily_visits <= 10)) return toast.error("As visitas por dia pelo cartão vão de 1 a 10.");
    setBusy(true);
    const loc = await locate();
    const saved = {
      cep: loc.cep, latitude: loc.latitude, longitude: loc.longitude,
      name: r.name.trim(), category: categoryLabel(r.category), description: r.description?.trim() || null, address: r.address?.trim() || null,
      city: r.city?.trim() || null, phone: r.phone?.trim() || null, instagram: r.instagram?.trim().replace(/^@/, "") || null,
      brand_color: r.brand_color, opening_schedule: r.opening_schedule ?? null,
      // o texto livre vira rótulo gerado a partir da estrutura; sem estrutura, mantém o texto antigo
      opening_hours: r.opening_schedule ? scheduleLabel(r.opening_schedule) || null : r.opening_hours?.trim() || null,
      google_review_url: google,
      timezone: r.timezone, is_active: r.is_active,
      // só envia se o banco já tem a coluna (veio na leitura)
      ...(r.card_daily_visits !== undefined ? { card_daily_visits: r.card_daily_visits } : {})
    };
    const { error } = await supabase.from("restaurants").update(saved).eq("id", r.id);
    setBusy(false);
    if (error) return toast.error(techError(error));
    setR((cur) => cur && { ...cur, ...saved });
    toast.success("Dados da loja salvos.");
    if (loc.note) toast.warning(loc.note);
    refresh();
  };

  const uploadMedia = async (kind: MediaKind, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast.error("Imagem muito grande (máximo 20 MB).");
    setUploading(kind);
    try {
      const img = await resizeImage(file, kind === "logo" ? "square" : "fit", 800);
      const path = `${r.id}/${kind}-${Date.now()}.${img.ext}`;
      const up = await supabase.storage.from(BUCKET).upload(path, img.blob, { contentType: img.type, cacheControl: "31536000", upsert: false });
      if (up.error) throw up.error;
      const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      const column = MEDIA_COLUMN[kind];
      const { error } = await supabase.from("restaurants").update({ [column]: url }).eq("id", r.id);
      if (error) {
        await supabase.storage.from(BUCKET).remove([path]);
        throw error;
      }
      const old = storagePath(r[column]);
      if (old && old !== path) await supabase.storage.from(BUCKET).remove([old]);
      setR((cur) => (cur ? { ...cur, [column]: url } : cur));
      toast.success(kind === "logo" ? "Logo atualizada." : "Capa atualizada.");
      refresh();
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setUploading(null);
    }
  };

  const removeMedia = async (kind: MediaKind) => {
    const column = MEDIA_COLUMN[kind];
    const old = storagePath(r[column]);
    setUploading(kind);
    const { error } = await supabase.from("restaurants").update({ [column]: null }).eq("id", r.id);
    if (!error && old) await supabase.storage.from(BUCKET).remove([old]);
    setUploading(null);
    if (error) return toast.error(techError(error));
    setR((cur) => (cur ? { ...cur, [column]: null } : cur));
    toast.success(kind === "logo" ? "Logo removida." : "Capa removida.");
    refresh();
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return toast.error("A senha precisa ter pelo menos 8 caracteres.");
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return toast.error(techError(error));
    toast.success("Senha alterada.");
    setPw("");
    setPwOpen(false);
  };

  return (
    <Page>
      <PageHeader title="Configurações" subtitle="Dados da loja, aparência no app e conta."
        actions={<Button variant="soft" icon={<Eye className="h-5 w-5" />} onClick={() => nav("/restaurant/ver-loja")}>Ver como cliente</Button>} />
      {restaurant && <StoreProfileCard store={restaurant} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form onSubmit={save} className="card space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-bold">Dados da loja</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" htmlFor="sn"><input id="sn" className="input" maxLength={80} value={r.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Categoria" htmlFor="sc">
              <select id="sc" className="input" value={categoryLabel(r.category)} onChange={(e) => set("category", e.target.value)}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Descrição" htmlFor="sd"><textarea id="sd" rows={3} className="input py-3" maxLength={400} value={r.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CEP" htmlFor="scep" hint={cepBusy ? "Buscando endereço…" : cepMsg ?? "Preenche rua, bairro e cidade automaticamente."}>
              <div className="relative">
                <MapPin className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-300" />
                <input id="scep" className="input pl-12" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
                  value={formatCep(r.cep ?? "")} onChange={(e) => set("cep", onlyDigits(e.target.value))} onBlur={fillFromCep} />
              </div>
            </Field>
            <div className="hidden sm:block" />
            <Field label="Endereço" htmlFor="sa"><input id="sa" className="input" value={r.address ?? ""} onChange={(e) => set("address", e.target.value)} /></Field>
            <Field label="Cidade" htmlFor="sct"><input id="sct" className="input" value={r.city ?? ""} onChange={(e) => set("city", e.target.value)} /></Field>
            <Field label="Telefone / WhatsApp" htmlFor="sp"><input id="sp" className="input" type="tel" value={r.phone ?? ""} onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label="Instagram" htmlFor="si"><input id="si" className="input" placeholder="@sualoja" value={r.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} /></Field>
            <Field label="Link de avaliação no Google" htmlFor="sg" hint="Opcional. Clientes que derem 4 ou 5 estrelas são convidados a avaliar lá também.">
              <input id="sg" className="input" type="url" inputMode="url" placeholder="https://g.page/r/.../review" maxLength={500} value={r.google_review_url ?? ""} onChange={(e) => set("google_review_url", e.target.value)} />
            </Field>
            <Field label="Fuso horário (relatórios)" htmlFor="stz">
              <select id="stz" className="input" value={r.timezone} onChange={(e) => set("timezone", e.target.value)}>
                {[...new Set([r.timezone, ...TIMEZONES])].map((t) => <option key={t} value={t}>{t.replace("America/", "").replace("_", " ")}</option>)}
              </select>
            </Field>
          </div>
          <fieldset id="shours" tabIndex={-1} className="min-w-0 space-y-2 outline-none">
            <legend className="label">Horário de funcionamento</legend>
            <p className="-mt-1 text-sm text-ink-400">Digite a hora de abrir e de fechar de cada dia. Dia sem hora fica fechado. Se fecha depois da meia-noite, use a hora do dia seguinte (ex.: 18:00 às 02:00).</p>
            <ul className="divide-y divide-dashed divide-ink-100 rounded-2xl ring-1 ring-ink-100">
              {WEEK_DISPLAY.map((d) => {
                const h = r.opening_schedule?.[d] ?? null;
                return (
                  <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
                    <span className="w-20 text-sm font-semibold">{DAY_LONG[d]}</span>
                    <label className="ml-auto flex items-center gap-2 text-sm text-ink-500 sm:ml-0">
                      <input type="checkbox" className="h-5 w-5 accent-brand-500" checked={!!h}
                        aria-label={`${DAY_LONG[d]}: aberto`} onChange={(e) => setDay(d, e.target.checked ? { open: "08:00", close: "18:00" } : null)} />
                      {h ? "Aberto" : "Fechado"}
                    </label>
                    <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                      <input type="time" className={`input h-11 min-w-0 flex-1 px-3 sm:w-36 sm:flex-none ${h ? "" : "text-ink-400"}`} aria-label={`${DAY_LONG[d]}: abre`} value={h?.open ?? ""} onChange={(e) => setDay(d, editDay(h, { open: e.target.value }))} />
                      <span className="text-sm text-ink-400">às</span>
                      <input type="time" className={`input h-11 min-w-0 flex-1 px-3 sm:w-36 sm:flex-none ${h ? "" : "text-ink-400"}`} aria-label={`${DAY_LONG[d]}: fecha`} value={h?.close ?? ""} onChange={(e) => setDay(d, editDay(h, { close: e.target.value }))} />
                    </div>
                  </li>
                );
              })}
            </ul>
            {firstOpen && (
              <Button type="button" size="sm" variant="soft" icon={<Copy className="h-4 w-4" />}
                onClick={() => set("opening_schedule", copyToAllDays(r.opening_schedule![firstOpen]!))}>Usar o horário de {DAY_LONG[firstOpen].toLowerCase()} em todos os dias</Button>
            )}
            <p className="text-sm text-ink-500" aria-live="polite">
              {r.opening_schedule ? <>No app: <b>{scheduleLabel(r.opening_schedule)}</b></> : r.opening_hours ? <>Texto atual: <b>{r.opening_hours}</b>. Preencha os horários acima para o app mostrar "aberto agora".</> : "Horário não informado."}
            </p>
          </fieldset>
          <div>
            <p className="label">Cor da loja no app</p>
            <div className="flex flex-wrap items-center gap-2">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => set("brand_color", c)} aria-label={`Cor ${c}`} aria-pressed={r.brand_color === c}
                  className={`h-11 w-11 rounded-full ring-offset-2 transition ${r.brand_color === c ? "ring-4 ring-ink-800" : ""}`} style={{ background: c }} />
              ))}
              <input type="color" aria-label="Outra cor" className="h-11 w-14 cursor-pointer rounded-xl border border-ink-100 bg-white p-1" value={r.brand_color} onChange={(e) => set("brand_color", e.target.value)} />
            </div>
          </div>
          {isOwner && <Switch id="sact" checked={r.is_active} onChange={(v) => set("is_active", v)} label="Loja visível para clientes" />}
          <Button type="submit" className="w-full" loading={busy}>Salvar</Button>
        </form>

        <div className="space-y-6">
          <section className="card space-y-4 p-5 sm:p-6">
            <h2 className="text-lg font-bold">Logo e capa</h2>
            <div>
              <p className="label">Capa (retangular)</p>
              <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-ink-50">
                <Photo src={r.cover_url} alt={`Capa ${r.name}`} color={r.brand_color} className="h-full w-full object-cover" />
              </div>
              <div className="mt-2 flex gap-2">
                <Button type="button" variant="soft" className="flex-1" id="scover" loading={uploading === "cover"} disabled={uploading !== null}
                  icon={<ImagePlus className="h-5 w-5" />} onClick={() => coverInput.current?.click()}>{r.cover_url ? "Trocar capa" : "Enviar capa"}</Button>
                {r.cover_url && <Button type="button" variant="ghost" aria-label="Remover capa" disabled={uploading !== null} onClick={() => removeMedia("cover")}><Trash2 className="h-5 w-5" /></Button>}
              </div>
              <input ref={coverInput} type="file" accept="image/*" className="hidden" onChange={(e) => uploadMedia("cover", e)} />
            </div>
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-ink-50">
                <Photo src={r.logo_url} alt={`Logo ${r.name}`} color={r.brand_color} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="label">Logo (quadrada)</p>
                <div className="flex gap-2">
                  <Button type="button" variant="soft" className="flex-1" id="slogo" loading={uploading === "logo"} disabled={uploading !== null}
                    icon={<ImagePlus className="h-5 w-5" />} onClick={() => logoInput.current?.click()}>{r.logo_url ? "Trocar logo" : "Enviar logo"}</Button>
                  {r.logo_url && <Button type="button" variant="ghost" aria-label="Remover logo" disabled={uploading !== null} onClick={() => removeMedia("logo")}><Trash2 className="h-5 w-5" /></Button>}
                </div>
              </div>
              <input ref={logoInput} type="file" accept="image/*" className="hidden" onChange={(e) => uploadMedia("logo", e)} />
            </div>
            <p className="text-xs text-ink-400">As imagens são reduzidas para no máximo 800 px antes do envio. A logo é cortada no centro em formato quadrado.</p>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Como aparece no app</h2>
            <div className="mt-4 flex items-center gap-4 rounded-2xl bg-ink-50 p-4">
              {r.logo_url ? (
                <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-2xl"><Photo src={r.logo_url} alt="" color={r.brand_color} className="h-full w-full object-cover" /></div>
              ) : <StoreAvatar name={r.name} color={r.brand_color} size={60} />}
              <div className="min-w-0"><p className="truncate font-display text-lg font-bold">{r.name}</p><p className="truncate text-sm text-ink-400">{r.category}{r.city ? ` · ${r.city}` : ""}</p></div>
            </div>
            <p className="label mt-5">Link da sua loja</p>
            <div className="flex gap-2">
              <input className="input text-sm" readOnly value={publicLink} aria-label="Link público" />
              <Button type="button" variant="soft" aria-label="Copiar link" onClick={() => navigator.clipboard.writeText(publicLink).then(() => toast.success("Link copiado."), () => toast.error("Não foi possível copiar."))}><Copy className="h-5 w-5" /></Button>
            </div>
          </section>

          {r.card_daily_visits !== undefined && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-bold">Cartão do cliente</h2>
              <Field label="Visitas por dia pelo cartão" htmlFor="scv" hint="Quantas vezes por dia o mesmo cliente ganha selos com o QR do cartão. Protege contra print compartilhado. O QR de venda não entra na conta.">
                <select id="scv" className="input" value={r.card_daily_visits} onChange={(e) => set("card_daily_visits", Number(e.target.value))}>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? "1 visita (recomendado)" : `${n} visitas`}</option>)}
                </select>
              </Field>
              <p className="mt-2 text-sm text-ink-400">Vale depois de tocar em salvar os dados da loja.</p>
            </section>
          )}

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Endereço dos QR Codes</h2>
            <div className={`mt-3 flex gap-3 rounded-2xl p-4 text-sm ${urlOk ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
              {urlOk ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}
              <p>
                {urlOk ? <>Os QR apontam para <b>{APP_URL}</b>, o endereço publicado.</> : <>Os QR apontam para <b>{APP_URL}</b>. Defina <code>VITE_PUBLIC_APP_URL</code> com o domínio publicado para não depender da pré-visualização.</>}
              </p>
            </div>
          </section>

          {!isStandalone() && (
            <section className="card space-y-3 p-5 sm:p-6">
              <h2 className="text-lg font-bold">App da loja</h2>
              <p className="text-sm text-ink-500">Instale no celular ou no tablet do balcão. Ele abre direto no painel, com atalhos para dar selos e validar prêmios.</p>
              <InstallApp otherwise={<p className="text-sm text-ink-500">Para instalar, abra o menu do navegador e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>} />
            </section>
          )}

          {isOwner && <UnitsSection />}
          {isOwner && (
            <section className="card flex flex-wrap items-center justify-between gap-3 p-5 sm:p-6">
              <div>
                <h2 className="text-lg font-bold">Equipe</h2>
                <p className="mt-1 text-sm text-ink-500">Funcionários, PIN do balcão e atividade de cada pessoa.</p>
              </div>
              <Button type="button" variant="soft" onClick={() => nav("/restaurant/equipe")}>Abrir Equipe</Button>
            </section>
          )}

          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="text-lg font-bold">Conta</h2>
            <p className="text-sm text-ink-500">{user?.email}</p>
            <Button variant="ghost" className="w-full justify-start" icon={<KeyRound className="h-5 w-5" />} onClick={() => setPwOpen(true)}>Alterar senha</Button>
            <Button variant="ghost" className="w-full justify-start text-red-600 hover:bg-red-50" icon={<LogOut className="h-5 w-5" />}
              onClick={async () => { await signOut(); nav("/restaurant/login", { replace: true }); }}>Sair</Button>
          </section>
        </div>
      </div>

      <Sheet open={pwOpen} onClose={() => setPwOpen(false)} title="Alterar senha">
        <form onSubmit={changePw} className="space-y-4">
          <Field label="Nova senha" htmlFor="np" hint="Mínimo de 8 caracteres"><input id="np" type="password" autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Button type="submit" className="w-full">Salvar nova senha</Button>
        </form>
      </Sheet>
    </Page>
  );
}
