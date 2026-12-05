import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Copy, ImagePlus, KeyRound, LogOut, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { APP_URL, appUrlFromEnv, CATEGORIES, looksLikePreview, TIMEZONES } from "@/lib/config";
import { techError } from "@/lib/errors";
import type { Restaurant } from "@/lib/types";
import { resizeImage } from "@/lib/image";
import { formatCep, geocodeAddress, lookupCep, onlyDigits } from "@/lib/geo";
import { Photo } from "@/components/Photo";
import { Button, Field, Page, PageHeader, Sheet, StoreAvatar, Switch } from "@/components/ui";

const BUCKET = "restaurant-media";
type MediaKind = "logo" | "cover";
const MEDIA_COLUMN = { logo: "logo_url", cover: "cover_url" } as const;

/** Caminho dentro do bucket a partir da URL pública (para apagar o arquivo antigo). */
function storagePath(url?: string | null) {
  const marker = `/object/public/${BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length).split("?")[0]) : null;
}

const COLORS = ["#FF7A00", "#E4572E", "#C2185B", "#7B3FA0", "#1F6FB2", "#0E8C7F", "#2E7D32", "#8A5A2B", "#1F2A44"];

export default function Settings() {
  const { restaurant, user, refresh, signOut } = useAuth();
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

  useEffect(() => setR(restaurant), [restaurant]);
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

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (r.name.trim().length < 2) return toast.error("Informe o nome da loja.");
    const cepDigits = onlyDigits(r.cep ?? "");
    if (cepDigits && cepDigits.length !== 8) return toast.error("O CEP precisa ter 8 dígitos.");
    setBusy(true);
    const loc = await locate();
    const { error } = await supabase.from("restaurants").update({
      cep: loc.cep, latitude: loc.latitude, longitude: loc.longitude,
      name: r.name.trim(), category: r.category, description: r.description?.trim() || null, address: r.address?.trim() || null,
      city: r.city?.trim() || null, phone: r.phone?.trim() || null, instagram: r.instagram?.trim().replace(/^@/, "") || null,
      brand_color: r.brand_color, opening_hours: r.opening_hours?.trim() || null, timezone: r.timezone, is_active: r.is_active
    }).eq("id", r.id);
    setBusy(false);
    if (error) return toast.error(techError(error));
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
      <PageHeader title="Configurações" subtitle="Dados da loja, aparência no app e conta." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form onSubmit={save} className="card space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-bold">Dados da loja</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" htmlFor="sn"><input id="sn" className="input" maxLength={80} value={r.name} onChange={(e) => set("name", e.target.value)} /></Field>
            <Field label="Categoria" htmlFor="sc">
              <select id="sc" className="input" value={r.category} onChange={(e) => set("category", e.target.value)}>
                {[...new Set([r.category, ...CATEGORIES])].map((c) => <option key={c}>{c}</option>)}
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
            <Field label="Horário de funcionamento" htmlFor="sh"><input id="sh" className="input" placeholder="Seg a sáb, 8h às 20h" value={r.opening_hours ?? ""} onChange={(e) => set("opening_hours", e.target.value)} /></Field>
            <Field label="Fuso horário (relatórios)" htmlFor="stz">
              <select id="stz" className="input" value={r.timezone} onChange={(e) => set("timezone", e.target.value)}>
                {[...new Set([r.timezone, ...TIMEZONES])].map((t) => <option key={t} value={t}>{t.replace("America/", "").replace("_", " ")}</option>)}
              </select>
            </Field>
          </div>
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
          <Switch id="sact" checked={r.is_active} onChange={(v) => set("is_active", v)} label="Loja visível para clientes" />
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
                <Button type="button" variant="soft" className="flex-1" loading={uploading === "cover"} disabled={uploading !== null}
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
                  <Button type="button" variant="soft" className="flex-1" loading={uploading === "logo"} disabled={uploading !== null}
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
              <StoreAvatar name={r.name} color={r.brand_color} size={60} />
              <div className="min-w-0"><p className="truncate font-display text-lg font-bold">{r.name}</p><p className="truncate text-sm text-ink-400">{r.category}{r.city ? ` · ${r.city}` : ""}</p></div>
            </div>
            <p className="label mt-5">Link da sua loja</p>
            <div className="flex gap-2">
              <input className="input text-sm" readOnly value={publicLink} aria-label="Link público" />
              <Button type="button" variant="soft" aria-label="Copiar link" onClick={() => navigator.clipboard.writeText(publicLink).then(() => toast.success("Link copiado."), () => toast.error("Não foi possível copiar."))}><Copy className="h-5 w-5" /></Button>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Endereço dos QR Codes</h2>
            <div className={`mt-3 flex gap-3 rounded-2xl p-4 text-sm ${urlOk ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
              {urlOk ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}
              <p>
                {urlOk ? <>Os QR apontam para <b>{APP_URL}</b>, o endereço publicado.</> : <>Os QR apontam para <b>{APP_URL}</b>. Defina <code>VITE_PUBLIC_APP_URL</code> com o domínio publicado para não depender da pré-visualização.</>}
              </p>
            </div>
          </section>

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
