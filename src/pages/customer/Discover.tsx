import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useDraft } from "@/lib/useDraft";
import { Link, useOutletContext } from "react-router-dom";
import { Bell, ChevronDown, Clock, Heart, MapPin, Navigation, Search, Star, Store } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useFavorites } from "@/lib/favorites";
import { loadShowcase, loadStores } from "@/lib/customerData";
import { useLoad } from "@/lib/useLoad";
import { cn, plural } from "@/lib/format";
import { Button, EmptyState, Page, Segmented, Sheet, Skeleton } from "@/components/ui";
import { browserPosition, formatCep, geocodeCep, haversineKm, onlyDigits, type LatLng } from "@/lib/geo";
import { techError } from "@/lib/errors";
import { filterAndSort, type DiscoverFilters } from "@/lib/discoverFilters";
import { SYSTEM_CATEGORIES, systemCategory, type CategoryId } from "@/lib/categories";
import { buildHighlights, matchMenu, matchStore, myPrizes, PLACE_SORTS, sortPlaces, type PlaceSort } from "@/lib/discoverView";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Logo } from "@/components/Logo";
import { SealBackdrop } from "@/components/Seal";
import { DishCard, Highlights, PlaceCard, PrizeCard, Shelf } from "@/components/DiscoverCards";
import type { CustomerOutlet } from "@/layouts/CustomerLayout";

const ALL = "todas" as const;
const RADII = ["1", "3", "5"] as const;
type Radius = (typeof RADII)[number];
const PRIZES_SHOWN = 12;

// Origem da busca por distância. Fica só na memória desta tela: nunca vai para o banco.
type Origin = { point: LatLng; label: string };
type GeoStatus = "asking" | "ready" | "denied" | "error" | "unsupported";

const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export default function Discover() {
  const { user, profile } = useAuth();
  const { unread } = useOutletContext<CustomerOutlet>();
  const { data, loading, error, reload } = useLoad(() => loadStores(user!.id), [user?.id]);
  const [q, setQ] = useDraft("descobrir-busca", "");
  const [cat, setCat] = useState<CategoryId | typeof ALL>(ALL);
  const [sort, setSort] = useState<PlaceSort>("near");
  const show = useLoad(() => (data ? loadShowcase(data) : Promise.resolve(null)), [data]);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [geo, setGeo] = useState<GeoStatus>("asking");
  const [radius, setRadius] = useState<Radius>("5");
  const [cepInput, setCepInput] = useState("");
  const [cepBusy, setCepBusy] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);
  const [locOpen, setLocOpen] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [withReward, setWithReward] = useState(false);
  const [onlyFav, setOnlyFav] = useState(false);
  const fav = useFavorites(user?.id);
  // "agora" atualizado a cada minuto, para o filtro "Aberto agora" não ficar velho
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const askBrowser = () => {
    setGeo("asking");
    browserPosition()
      .then((point) => { setOrigin({ point, label: "sua localização" }); setGeo("ready"); setLocOpen(false); })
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
      setLocOpen(false);
    } catch (err) {
      setCepError(techError(err));
    } finally {
      setCepBusy(false);
    }
  };

  // categorias do sistema que têm loja (o ícone vem do sistema, não do texto da loja)
  const cats = useMemo(() => {
    const present = new Set((data ?? []).filter((s) => s.rewards.length).map((s) => systemCategory(s.restaurant.category)));
    return SYSTEM_CATEGORIES.filter((c) => present.has(c.id));
  }, [data]);

  const menu = useMemo(() => show.data?.menu ?? [], [show.data]);
  const highlights = useMemo(() => buildHighlights(data ?? [], show.data?.challenges ?? [], show.data?.campaigns ?? []), [data, show.data]);
  const dishes = useMemo(() => menu.filter((m) => m.image_url).slice(0, 12), [menu]);

  const prizes = useMemo(() => myPrizes(data ?? []), [data]);

  // busca (nome da loja ou da recompensa) + dados que a função de filtros precisa
  const searched = useMemo(() => {
    return (data ?? [])
      .map((s) => ({ s, hit: matchStore(s, q), menuHits: matchMenu(menu.filter((m) => m.restaurant_id === s.restaurant.id), q) }))
      .filter((x) => x.hit.match || x.menuHits.length > 0)
      .map(({ s, hit, menuHits }) => {
        const r = s.restaurant;
        const km = origin && r.latitude != null && r.longitude != null ? haversineKm(origin.point, { lat: r.latitude, lng: r.longitude }) : null;
        const bal = s.balance?.balance ?? 0;
        return {
          ...s,
          km,
          hitIds: hit.rewardIds,
          menuHits,
          id: r.id,
          name: r.name,
          category: systemCategory(r.category),
          schedule: r.opening_schedule ?? null,
          timeZone: r.timezone || "America/Sao_Paulo",
          distanceKm: km,
          availableRewards: s.rewards.filter((rw) => rw.stamps_cost <= bal && (rw.stock === null || rw.stock > 0)).length,
          activeRewards: s.rewards.length
        };
      });
  }, [data, q, origin, menu]);

  const filters: DiscoverFilters = { openNow, category: cat === ALL ? null : cat, withReward, maxKm: origin ? Number(radius) : null };
  const keepFav = <T extends { id: string }>(xs: T[]) => (onlyFav ? xs.filter((x) => fav.ids.has(x.id)) : xs);
  const list0 = useMemo(() => filterAndSort(searched, filters, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, origin, radius, now]);
  const list = sortPlaces(keepFav(list0), sort);

  // fora do raio ou sem endereço no mapa: aparecem abaixo, em vez de sumir
  const withoutRadius = useMemo(() => filterAndSort(searched, { ...filters, maxKm: null }, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, now]);
  const farther = origin ? sortPlaces(keepFav(withoutRadius.filter((s) => !list0.includes(s))), sort) : [];
  const anyFilter = openNow || withReward || onlyFav || cat !== ALL || !!q;
  const clearFilters = () => { setOpenNow(false); setWithReward(false); setOnlyFav(false); setCat(ALL); setQ(""); };

  const first = (profile?.full_name ?? "").split(" ")[0];
  const browsing = cat === ALL && !anyFilter; // vitrine só quando a pessoa não está procurando algo
  const total = list.length + farther.length;
  const place = (x: (typeof list)[number]) => <PlaceCard key={x.id} s={x} now={now} fav={fav.ids.has(x.id)} onFav={() => fav.toggle(x.id)} />;
  const grid = "grid gap-4 md:grid-cols-2 lg:grid-cols-3";

  return (
    <Page>
      {/* Cabeçalho da marca: onde a pessoa está, saudação e a busca apoiada na borda */}
      <header className="relative overflow-hidden rounded-b-[2rem] bg-brand-500 px-5 pb-12 pt-5 text-navy safe-t lg:mt-5 lg:rounded-[2rem] lg:px-8 lg:pt-8">
        <SealBackdrop className="-bottom-28 -right-20 h-80 w-80 text-navy/[.07]" />
        <div className="relative">
          <div className="flex items-center justify-between lg:hidden">
            <span role="img" aria-label="Stamply"><Logo className="text-navy" /></span>
            <Link to="/app/avisos" className="relative grid h-11 w-11 place-items-center rounded-2xl bg-navy text-white" aria-label={`Avisos${unread ? `, ${unread} novos` : ""}`}>
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-bold text-navy ring-2 ring-brand-500">{unread > 9 ? "9+" : unread}</span>
              )}
            </Link>
          </div>
          <h1 className="mt-3 text-[26px] font-bold leading-tight text-navy lg:mt-0 lg:text-4xl">{first ? `Olá, ${first}!` : "Descobrir"}</h1>
          <button type="button" onClick={() => { setLocOpen(true); setCepError(null); }} className="-ml-1 flex min-h-[40px] max-w-full items-center gap-1.5 rounded-xl px-1 text-sm font-semibold text-navy">
            <MapPin className="h-4 w-4 shrink-0" />
            <span className="truncate">{origin ? `Perto de ${origin.label}, até ${radius} km` : geo === "asking" ? "Buscando sua localização…" : "Informar onde estou"}</span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>
        </div>
      </header>

      <div className="relative z-10 -mt-7 px-5 lg:px-8">
        <label className="relative block">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted/70" />
          <input type="search" aria-label="Buscar loja, prêmio ou produto" placeholder="Buscar loja, prêmio ou produto"
            className="h-[52px] w-full rounded-full bg-surface pl-12 pr-4 text-fg shadow-ticket ring-1 ring-line placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {cats.length > 0 && (
        <div role="group" aria-label="Categorias" className="no-scrollbar mt-5 flex gap-3 overflow-x-auto px-5 pb-1">
          {([ALL, ...cats.map((c) => c.id)] as (CategoryId | typeof ALL)[]).map((id) => {
            const active = cat === id;
            const label = id === ALL ? "Todas" : SYSTEM_CATEGORIES.find((c) => c.id === id)!.label;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setCat(id)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
                <span className={cn("grid h-[60px] w-[60px] place-items-center rounded-[20px] ring-1 transition duration-300 active:scale-90", active ? "bg-brand-500 ring-brand-500" : "bg-surface ring-line")}>
                  {active ? <CategoryIcon id={id} className="h-7 w-7 !text-navy" /> : <CategoryIcon id={id} className="h-7 w-7 !text-fg" />}
                </span>
                <span className={cn("w-full text-center text-xs leading-tight", active ? "font-bold text-fg" : "font-semibold text-muted")}>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {browsing && <Highlights items={highlights} />}

      {browsing && prizes.length > 0 && (
        <Shelf id="prizes-t" title="Seus prêmios">
          {prizes.slice(0, PRIZES_SHOWN).map((p) => <PrizeCard key={p.reward.id} p={p} />)}
        </Shelf>
      )}

      {browsing && dishes.length > 0 && (
        <Shelf id="menu-t" title="Do cardápio das lojas">
          {dishes.map((m) => <DishCard key={m.id} item={m} store={(data ?? []).find((x) => x.restaurant.id === m.restaurant_id)!.restaurant} />)}
        </Shelf>
      )}

      {/* Lugares: filtros junto dos resultados que eles mudam */}
      <section aria-labelledby="places-t" className="mt-8 pb-6">
        <div className="flex items-baseline justify-between px-5">
          <h2 id="places-t" className="text-xl font-bold">Lugares</h2>
          {data && <span className="text-sm text-muted">{plural(total, "lugar", "lugares")}</span>}
        </div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5 py-0.5 [&>button]:shrink-0" role="group" aria-label="Filtros">
        <label className="relative inline-flex min-h-[40px] shrink-0 items-center rounded-full bg-surface text-sm font-semibold ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
          <span className="sr-only">Ordenar lojas</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as PlaceSort)} className="h-10 cursor-pointer appearance-none rounded-full bg-transparent pl-4 pr-9 text-fg outline-none [&>option]:bg-surface">
            {PLACE_SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4" aria-hidden />
        </label>
        <button type="button" aria-pressed={openNow} onClick={() => setOpenNow((v) => !v)}
          className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", openNow ? "bg-brand-500 text-navy ring-brand-500" : "bg-surface text-fg ring-line")}>
          <Clock className="h-4 w-4" /> Aberto agora
        </button>
        <button type="button" aria-pressed={withReward} onClick={() => setWithReward((v) => !v)}
          className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", withReward ? "bg-brand-500 text-navy ring-brand-500" : "bg-surface text-fg ring-line")}>
          <Star className={cn("h-4 w-4", withReward ? "fill-navy" : "fill-brand-500 text-brand-500")} aria-hidden /> Com prêmio
        </button>
        {fav.ids.size > 0 && (
          <button type="button" aria-pressed={onlyFav} onClick={() => setOnlyFav((v) => !v)}
            className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", onlyFav ? "bg-brand-500 text-navy ring-brand-500" : "bg-surface text-fg ring-line")}>
            <Heart className={cn("h-4 w-4", onlyFav ? "fill-navy" : "fill-brand-500 text-brand-500")} aria-hidden /> Favoritas
          </button>
        )}
      </div>
        <div className="mt-4 px-5">
          {loading && !data ? (
            <div className={grid}>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>
          ) : error ? (
            <EmptyState icon={<Store />} title="Não foi possível carregar" text="Verifique a internet." action={<button className="font-semibold text-accent" onClick={() => reload()}>Tentar de novo</button>} />
          ) : total === 0 ? (
            anyFilter ? (
              <EmptyState icon={<Store />} title="Nenhum lugar com esses filtros" text={q ? `Nada com "${q.trim()}" no nome da loja, dos prêmios ou do cardápio.` : "Tente tirar algum filtro."}
                action={<Button variant="soft" onClick={clearFilters}>Limpar filtros</Button>} />
            ) : (
              <EmptyState icon={<Store />} title="Nenhum lugar ainda" text="Assim que lojas entrarem no Stamply, elas aparecem aqui." />
            )
          ) : (
            <>
              <div className={grid}>{list.map(place)}</div>
              {farther.length > 0 && (
                <>
                  <p className={cn("mb-3 text-sm text-muted", list.length > 0 && "mt-6")}>{list.length > 0 ? `A mais de ${radius} km ou sem endereço no mapa` : `Ainda não há lojas a até ${radius} km. Veja as outras:`}</p>
                  <div className={grid}>{farther.map(place)}</div>
                </>
              )}
            </>
          )}
        </div>
      </section>

      {/* Localização: navegador ou CEP; nada disso é salvo */}
      <Sheet open={locOpen} onClose={() => setLocOpen(false)} title="Onde você está?">
        {origin && (
          <div className="mb-5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">Mostrar lojas a até</span>
            <Segmented value={radius} onChange={setRadius} options={RADII.map((r) => ({ value: r, label: `${r} km` }))} />
          </div>
        )}
        <form onSubmit={submitCep} className="space-y-3">
          <p className="text-sm text-muted">
            {geo === "denied" ? "O navegador não liberou sua localização. Digite seu CEP para ver as lojas perto de você." : "Digite um CEP para ver as lojas perto dele."}
          </p>
          <div className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Seu CEP</span>
              <input className="input" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" maxLength={9}
                value={formatCep(cepInput)} onChange={(e) => setCepInput(onlyDigits(e.target.value))} aria-invalid={!!cepError} />
            </label>
            <Button type="submit" loading={cepBusy}>Buscar</Button>
          </div>
          {cepError && <p className="text-sm text-bad" role="alert">{cepError}</p>}
          {geo !== "unsupported" && <Button type="button" variant="soft" className="w-full" loading={geo === "asking"} icon={<Navigation className="h-5 w-5" />} onClick={askBrowser}>Usar minha localização</Button>}
          <p className="text-xs text-muted">Sua localização e seu CEP ficam só neste aparelho, só enquanto esta tela está aberta.</p>
        </form>
      </Sheet>
    </Page>
  );
}
