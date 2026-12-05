import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import { Bell, Clock, Crosshair, Gift, LocateOff, MapPin, Navigation, Search, Store, Ticket as TicketIcon } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { loadStores, nextReward } from "@/lib/customerData";
import { useLoad } from "@/lib/useLoad";
import { cn, faltam, plural } from "@/lib/format";
import { Badge, Button, EmptyState, Page, Segmented, Skeleton } from "@/components/ui";
import { browserPosition, distanceLabel, formatCep, geocodeCep, haversineKm, onlyDigits, type LatLng } from "@/lib/geo";
import { techError } from "@/lib/errors";
import { filterAndSort, type DiscoverFilters } from "@/lib/discoverFilters";
import { Photo } from "@/components/Photo";
import type { CustomerOutlet } from "@/layouts/CustomerLayout";

const ALL = "Todas";
const RADII = ["1", "3", "5"] as const;
type Radius = (typeof RADII)[number];

// Origem da busca por distância. Fica só na memória desta tela: nunca vai para o banco.
type Origin = { point: LatLng; label: string };
type GeoStatus = "asking" | "ready" | "denied" | "error" | "unsupported";

const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

const categoryEmoji = (c: string) => {
  const v = c.toLowerCase();
  if (v.includes("hamb") || v.includes("lanche")) return "🍔";
  if (v.includes("pizza")) return "🍕";
  if (v.includes("caf")) return "☕";
  if (v.includes("japon") || v.includes("sushi")) return "🍣";
  if (v.includes("padaria") || v.includes("doce") || v.includes("bolo")) return "🥐";
  if (v.includes("açaí") || v.includes("acai") || v.includes("sorvete")) return "🍧";
  return "🍽️";
};

export default function Discover() {
  const { user, profile } = useAuth();
  const { unread } = useOutletContext<CustomerOutlet>();
  const { data, loading, error, reload } = useLoad(() => loadStores(user!.id), [user?.id]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>(ALL);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [geo, setGeo] = useState<GeoStatus>("asking");
  const [radius, setRadius] = useState<Radius>("5");
  const [cepInput, setCepInput] = useState("");
  const [cepBusy, setCepBusy] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);
  const [showCep, setShowCep] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [withReward, setWithReward] = useState(false);
  // "agora" atualizado a cada minuto, para o filtro "Aberto agora" não ficar velho
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const askBrowser = () => {
    setGeo("asking");
    browserPosition()
      .then((point) => { setOrigin({ point, label: "sua localização" }); setGeo("ready"); setShowCep(false); })
      .catch((e: GeolocationPositionError | Error) =>
        // 1 = permissão negada; 2/3 = sem sinal ou demorou: dá para tentar de novo
        setGeo(!("geolocation" in navigator) ? "unsupported" : "code" in e && e.code === 1 ? "denied" : "error"));
  };

  useEffect(askBrowser, []);

  const submitCep = async (e: FormEvent) => {
    e.preventDefault();
    const cep = onlyDigits(cepInput);
    if (cep.length !== 8) return setCepError("Digite os 8 números do CEP.");
    setCepBusy(true);
    setCepError(null);
    try {
      const hit = await geocodeCep(cep);
      if (!hit) return setCepError("Não encontramos esse CEP no mapa. Confira os números.");
      setOrigin({ point: hit.point, label: `CEP ${formatCep(cep)}${hit.info.district ? ` · ${hit.info.district}` : ""}` });
      setShowCep(false);
    } catch (err) {
      setCepError(techError(err));
    } finally {
      setCepBusy(false);
    }
  };

  const cats = useMemo(() => Array.from(new Set((data ?? []).map((s) => s.restaurant.category))).sort(), [data]);

  const prizes = useMemo(
    () =>
      (data ?? [])
        .flatMap((s) => s.rewards.map((rw) => ({ ...rw, store: s.restaurant })))
        .sort((a, b) => a.stamps_cost - b.stamps_cost)
        .slice(0, 10),
    [data]
  );

  // busca por texto + dados que a função de filtros precisa (distância e prêmios já liberados para o cliente)
  const searched = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data ?? [])
      .filter((s) => !term || [s.restaurant.name, s.restaurant.category, s.restaurant.city ?? ""].some((v) => v.toLowerCase().includes(term)))
      .map((s) => {
        const r = s.restaurant;
        const km = origin && r.latitude != null && r.longitude != null ? haversineKm(origin.point, { lat: r.latitude, lng: r.longitude }) : null;
        const bal = s.balance?.balance ?? 0;
        return {
          ...s,
          km,
          id: r.id,
          name: r.name,
          category: r.category,
          schedule: r.opening_schedule ?? null,
          timeZone: r.timezone || "America/Sao_Paulo",
          distanceKm: km,
          availableRewards: s.rewards.filter((rw) => rw.stamps_cost <= bal && (rw.stock === null || rw.stock > 0)).length,
          activeRewards: s.rewards.length
        };
      });
  }, [data, q, origin]);

  const filters: DiscoverFilters = { openNow, category: cat === ALL ? null : cat, withReward, maxKm: origin ? Number(radius) : null };
  const list = useMemo(() => filterAndSort(searched, filters, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, origin, radius, now]);

  // sem o raio: para saber se foi o raio que esvaziou a lista e qual a loja mais próxima fora dele
  const withoutRadius = useMemo(() => filterAndSort(searched, { ...filters, maxKm: null }, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, now]);
  const nearestOutside = origin ? withoutRadius.find((s) => s.km !== null && s.km > Number(radius)) ?? null : null;
  const noCoords = origin ? withoutRadius.filter((s) => s.km === null).length : 0;
  const anyFilter = openNow || withReward || cat !== ALL || !!q;
  const clearFilters = () => { setOpenNow(false); setWithReward(false); setCat(ALL); setQ(""); };

  const first = (profile?.full_name ?? "").split(" ")[0];

  return (
    <Page>
      {/* Cabeçalho laranja com busca, no estilo dos apps de delivery */}
      <header className="relative overflow-hidden rounded-b-[2rem] bg-brand-500 px-5 pb-7 pt-8 text-white shadow-lg shadow-brand-500/30 safe-t">
        <div className="relative flex items-start justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-white/85"><MapPin className="h-4 w-4" /> {origin ? `Perto de ${origin.label}` : "Lugares perto de você"}</p>
            <h1 className="mt-1 text-[26px] font-bold text-white">{first ? `Olá, ${first}!` : "Descobrir"}</h1>
          </div>
          <Link to="/app/avisos" className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/20" aria-label={`Avisos${unread ? `, ${unread} novos` : ""}`}>
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-ink-800 px-1 text-[11px] font-bold">
                {unread > 9 ? "9+" : unread}
              </motion.span>
            )}
          </Link>
        </div>
        <label className="relative mt-5 block">
          <span className="sr-only">Buscar lojas ou categorias</span>
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-300" />
          <input className="h-[52px] w-full rounded-full bg-white pl-12 pr-4 text-ink-800 shadow-sm placeholder:text-ink-300 focus:outline-none focus:ring-4 focus:ring-ink-800/20"
            placeholder="Buscar restaurantes ou categorias" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </header>

      {/* Localização: navegador ou CEP; nada disso é salvo */}
      <section className="mx-5 mt-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-ink-100" aria-label="Localização">
        {geo === "asking" && !origin ? (
          <p className="flex items-center gap-2 text-sm text-ink-500"><Crosshair className="h-4 w-4 animate-pulse text-brand-500" /> Pedindo sua localização para mostrar as lojas mais próximas…</p>
        ) : origin && !showCep ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 text-sm text-ink-600">
                <Navigation className="h-4 w-4 shrink-0 text-brand-500" />
                <span className="truncate">Distâncias a partir de <b>{origin.label}</b></span>
              </p>
              <button type="button" className="shrink-0 text-sm font-semibold text-brand-600" onClick={() => { setShowCep(true); setCepError(null); }}>Trocar CEP</button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-ink-500">Raio</span>
              <Segmented value={radius} onChange={setRadius} options={RADII.map((r) => ({ value: r, label: `${r} km` }))} />
            </div>
          </div>
        ) : (
          <form onSubmit={submitCep} className="space-y-2">
            <p className="flex items-start gap-2 text-sm text-ink-600">
              <LocateOff className="mt-0.5 h-4 w-4 shrink-0 text-ink-400" />
              {showCep ? "Digite um CEP para ver as lojas perto dele." : geo === "denied" ? "Sem acesso à sua localização. Digite seu CEP para ver as lojas perto de você." : "Não conseguimos sua localização. Digite seu CEP para ver as lojas perto de você."}
            </p>
            <div className="flex gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Seu CEP</span>
                <input className="input" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
                  value={formatCep(cepInput)} onChange={(e) => setCepInput(onlyDigits(e.target.value))} aria-invalid={!!cepError} />
              </label>
              <Button type="submit" loading={cepBusy}>Buscar</Button>
            </div>
            {cepError && <p className="text-sm text-red-600" role="alert">{cepError}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {geo !== "unsupported" && <button type="button" className="font-semibold text-brand-600" onClick={askBrowser}>Usar minha localização</button>}
              {showCep && origin && <button type="button" className="font-semibold text-ink-500" onClick={() => setShowCep(false)}>Cancelar</button>}
            </div>
            <p className="text-xs text-ink-400">Sua localização e seu CEP ficam só neste aparelho, apenas enquanto a tela está aberta.</p>
          </form>
        )}
      </section>

      <div className="pt-5">
        {/* Categorias com ícone, em rolagem horizontal */}
        {cats.length > 0 && (
          <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1">
            {[ALL, ...cats].map((c) => {
              const active = cat === c;
              return (
                <button key={c} onClick={() => setCat(c)} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
                  <span className={cn("grid h-16 w-16 place-items-center rounded-2xl bg-white text-2xl shadow-sm ring-1 transition", active ? "ring-2 ring-brand-500" : "ring-ink-100")}>
                    {c === ALL ? "✨" : categoryEmoji(c)}
                  </span>
                  <span className={cn("max-w-full truncate text-xs font-semibold", active ? "text-brand-600" : "text-ink-600")}>{c}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Prêmios de todas as lojas, com foto */}
        {prizes.length > 0 && cat === ALL && !q && (
          <section className="mt-6">
            <h2 className="mb-3 flex items-center gap-2 px-5 text-lg font-bold"><TicketIcon className="h-5 w-5 text-brand-500" /> Prêmios para resgatar</h2>
            <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1">
              {prizes.map((p) => (
                <Link key={p.id} to={`/app/loja/${p.store.slug}`} className="w-40 shrink-0 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-100">
                  <div className="relative h-24">
                    <Photo src={p.image_url} alt={p.name} color={p.store.brand_color}
                      fallback={<Gift className="h-8 w-8 opacity-90" />} />
                    <span className="absolute right-2 top-2 rounded-full bg-ink-800/90 px-2 py-0.5 text-xs font-bold text-white">{p.stamps_cost} selos</span>
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-1 text-sm font-bold">{p.name}</p>
                    <p className="line-clamp-1 text-xs text-ink-400">{p.store.name}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="px-5">
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filtros">
            <button type="button" aria-pressed={openNow} onClick={() => setOpenNow((v) => !v)}
              className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", openNow ? "bg-brand-500 text-white ring-brand-500" : "bg-white text-ink-600 ring-ink-100")}>
              <Clock className="h-4 w-4" /> Aberto agora
            </button>
            <button type="button" aria-pressed={withReward} onClick={() => setWithReward((v) => !v)}
              className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", withReward ? "bg-brand-500 text-white ring-brand-500" : "bg-white text-ink-600 ring-ink-100")}>
              <Gift className="h-4 w-4" /> Com prêmio
            </button>
          </div>
          <div className="mb-3 mt-5 flex items-baseline justify-between">
            <h2 className="text-lg font-bold">{cat === ALL ? (origin ? "Perto de você" : "Restaurantes parceiros") : cat}</h2>
            {data && <span className="text-sm text-ink-400">{list.length} {list.length === 1 ? "lugar" : "lugares"}</span>}
          </div>

          {loading && !data ? (
            <div className="space-y-5">{[0, 1].map((i) => <Skeleton key={i} className="h-[230px]" />)}</div>
          ) : error ? (
            <EmptyState icon={<Store />} title="Não foi possível carregar" text="Verifique a internet." action={<button className="font-semibold text-brand-600" onClick={() => reload()}>Tentar de novo</button>} />
          ) : origin && list.length === 0 && withoutRadius.length > 0 ? (
            <EmptyState icon={<MapPin />} title={`Nenhuma loja a até ${radius} km`}
              text={
                nearestOutside
                  ? `A mais próxima${anyFilter ? " com esses filtros" : ""} é ${nearestOutside.restaurant.name}, ${distanceLabel(nearestOutside.km!)} de ${origin.label}.`
                  : `Nenhuma loja${anyFilter ? " com esses filtros" : ""} cadastrou o endereço no mapa ainda.`
              }
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  {radius !== "5" && <Button variant="soft" onClick={() => setRadius("5")}>Ver até 5 km</Button>}
                  <Button variant="ghost" onClick={() => { setShowCep(true); setCepError(null); }}>Trocar CEP</Button>
                </div>
              } />
          ) : list.length === 0 ? (
            anyFilter ? (
              <EmptyState icon={<Store />} title="Nenhuma loja com esses filtros"
                text={[
                  openNow && "aberta agora",
                  withReward && "com prêmio que você já pode resgatar",
                  cat !== ALL && `na categoria ${cat}`,
                  q && `com "${q.trim()}" no nome`
                ].filter(Boolean).join(", ").replace(/^/, "Não achamos loja ") + "."}
                action={<Button variant="soft" onClick={clearFilters}>Limpar filtros</Button>} />
            ) : (
              <EmptyState icon={<Store />} title="Nenhuma loja ainda" text="Assim que restaurantes entrarem no Stamply, eles aparecem aqui." />
            )
          ) : (
            <>
            <ul className="space-y-5 pb-4">
              {list.map((s, i) => {
                const bal = s.balance?.balance ?? 0;
                const nx = nextReward(s.rewards, bal);
                const ready = s.rewards.some((r) => r.stamps_cost <= bal);
                const goal = nx?.stamps_cost ?? s.program?.stamps_required ?? 10;
                return (
                  <motion.li key={s.restaurant.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }}>
                    <Link to={`/app/loja/${s.restaurant.slug}`} className="block overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-100 transition hover:shadow-md">
                      <div className="relative h-36">
                        <Photo src={s.restaurant.cover_url} alt={s.restaurant.name} color={s.restaurant.brand_color}
                          fallback={<span className="font-display text-4xl font-bold">{initials(s.restaurant.name)}</span>} />
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-ink-800 shadow">
                          <TicketIcon className="h-3.5 w-3.5 text-brand-500" /> Programa de selos
                        </span>
                      </div>
                      <div className="relative px-4 pb-4 pt-8">
                        <div className="absolute -top-7 left-4 grid h-14 w-14 place-items-center overflow-hidden rounded-2xl bg-white shadow ring-1 ring-ink-100">
                          <Photo src={s.restaurant.logo_url} alt={`Logo ${s.restaurant.name}`} color={s.restaurant.brand_color}
                            className="p-1 object-contain" fallback={<span className="font-display text-sm font-bold">{initials(s.restaurant.name)}</span>} />
                        </div>
                        <p className="truncate font-display text-lg font-bold">{s.restaurant.name}</p>
                        <p className="truncate text-sm text-ink-400">
                          {s.km !== null && <b className="font-semibold text-brand-600">{distanceLabel(s.km)} · </b>}
                          {s.restaurant.category}{s.restaurant.city ? ` · ${s.restaurant.city}` : ""}
                        </p>
                        {s.balance ? (
                          <p className="mt-2 text-xs font-semibold text-ink-500">
                            {ready ? <span className="text-brand-600">Recompensa disponível!</span> : nx ? `${faltam(nx.stamps_cost - bal)} para ${nx.name}` : plural(bal, "selo", "selos")}
                            {" "}· {bal} / {goal}
                          </p>
                        ) : (
                          <div className="mt-2"><Badge tone="brand"><Gift className="h-3.5 w-3.5" /> Programa de fidelidade</Badge></div>
                        )}
                      </div>
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
            {noCoords > 0 && <p className="pb-4 text-center text-xs text-ink-400">{noCoords === 1 ? "1 loja ainda não cadastrou" : `${noCoords} lojas ainda não cadastraram`} o endereço no mapa e não aparece{noCoords === 1 ? "" : "m"} na busca por distância.</p>}
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
