import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useDraft } from "@/lib/useDraft";
import { Link, useOutletContext } from "react-router-dom";
import { Bell, ChevronRight, Heart, Clock, Crosshair, Gift, LocateOff, MapPin, Navigation, Search, Star, Store } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useFavorites } from "@/lib/favorites";
import { loadStores, type StoreCard } from "@/lib/customerData";
import { useLoad } from "@/lib/useLoad";
import { cn, plural } from "@/lib/format";
import { Button, EmptyState, Page, Segmented, Skeleton } from "@/components/ui";
import { browserPosition, distanceLabel, formatCep, geocodeCep, haversineKm, onlyDigits, type LatLng } from "@/lib/geo";
import { techError } from "@/lib/errors";
import { filterAndSort, type DiscoverFilters } from "@/lib/discoverFilters";
import { openStatus } from "@/lib/openStatus";
import { categoryLabel, SYSTEM_CATEGORIES, systemCategory, type CategoryId } from "@/lib/categories";
import { matchStore, myPrizes, storeRewardRows, type RewardStatus } from "@/lib/discoverView";
import { CATEGORY_ICON, CategoryIcon } from "@/components/CategoryIcon";
import { Logo } from "@/components/Logo";
import { Photo } from "@/components/Photo";
import type { Reward } from "@/lib/types";
import type { CustomerOutlet } from "@/layouts/CustomerLayout";

const ALL = "todas" as const;
const RADII = ["1", "3", "5"] as const;
type Radius = (typeof RADII)[number];
const PRIZES_SHOWN = 5;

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
  const [allPrizes, setAllPrizes] = useState(false);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [geo, setGeo] = useState<GeoStatus>("asking");
  const [radius, setRadius] = useState<Radius>("5");
  const [cepInput, setCepInput] = useState("");
  const [cepBusy, setCepBusy] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);
  const [showCep, setShowCep] = useState(false);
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

  // categorias do sistema que têm loja (o ícone vem do sistema, não do texto da loja)
  const cats = useMemo(() => {
    const present = new Set((data ?? []).filter((s) => s.rewards.length).map((s) => systemCategory(s.restaurant.category)));
    return SYSTEM_CATEGORIES.filter((c) => present.has(c.id));
  }, [data]);

  const prizes = useMemo(() => myPrizes(data ?? []), [data]);

  // busca (nome da loja ou da recompensa) + dados que a função de filtros precisa
  const searched = useMemo(() => {
    return (data ?? [])
      .map((s) => ({ s, hit: matchStore(s, q) }))
      .filter((x) => x.hit.match)
      .map(({ s, hit }) => {
        const r = s.restaurant;
        const km = origin && r.latitude != null && r.longitude != null ? haversineKm(origin.point, { lat: r.latitude, lng: r.longitude }) : null;
        const bal = s.balance?.balance ?? 0;
        return {
          ...s,
          km,
          hitIds: hit.rewardIds,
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
  }, [data, q, origin]);

  const filters: DiscoverFilters = { openNow, category: cat === ALL ? null : cat, withReward, maxKm: origin ? Number(radius) : null };
  const keepFav = <T extends { id: string }>(xs: T[]) => (onlyFav ? xs.filter((x) => fav.ids.has(x.id)) : xs);
  const list0 = useMemo(() => filterAndSort(searched, filters, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, origin, radius, now]);
  const list = keepFav(list0);

  // fora do raio ou sem endereço no mapa: aparecem abaixo, em vez de sumir
  const withoutRadius = useMemo(() => filterAndSort(searched, { ...filters, maxKm: null }, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, openNow, cat, withReward, now]);
  const farther = origin ? keepFav(withoutRadius.filter((s) => !list0.includes(s))) : [];
  const anyFilter = openNow || withReward || onlyFav || cat !== ALL || !!q;
  const clearFilters = () => { setOpenNow(false); setWithReward(false); setOnlyFav(false); setCat(ALL); setQ(""); };

  const first = (profile?.full_name ?? "").split(" ")[0];
  const showPrizes = prizes.length > 0 && cat === ALL && !q;
  const shownPrizes = allPrizes ? prizes : prizes.slice(0, PRIZES_SHOWN);

  return (
    <Page className="bg-dots">
      {/* Cabeçalho em degradê quente (app de consumo) com malha de pontos; texto branco */}
      <header className="relative overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-brand-600 to-rose-600 px-5 pb-6 pt-6 text-white safe-t">
        <div className="bg-dots-head pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative">
        <div className="flex items-center justify-between">
          <span role="img" aria-label="Stamply"><Logo light /></span>
          <Link to="/app/avisos" className="relative grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15" aria-label={`Avisos${unread ? `, ${unread} novos` : ""}`}>
            <Bell className="h-5 w-5" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-navy">{unread > 9 ? "9+" : unread}</span>
            )}
          </Link>
        </div>
        <h1 className="mt-4 text-[26px] font-bold leading-tight text-white">{first ? `Olá, ${first}!` : "Descobrir"}</h1>
        <p className="text-sm text-white/80">Junte selos e troque por prêmios nos lugares perto de você.</p>
        </div>
      </header>

      {/* Localização: navegador ou CEP; nada disso é salvo */}
      <section className="mx-5 mt-3 rounded-3xl bg-surface p-4 shadow-sm ring-1 ring-line" aria-label="Localização">
        {geo === "asking" && !origin ? (
          <p className="flex items-center gap-2 text-sm text-muted"><Crosshair className="h-4 w-4 animate-pulse text-brand-500" /> Pedindo sua localização para mostrar as lojas mais próximas…</p>
        ) : origin && !showCep ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 text-sm text-muted">
                <Navigation className="h-4 w-4 shrink-0 text-brand-500" />
                <span className="truncate">Distâncias a partir de <b>{origin.label}</b></span>
              </p>
              <button type="button" className="shrink-0 text-sm font-semibold text-accent" onClick={() => { setShowCep(true); setCepError(null); }}>Trocar CEP</button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-muted">Raio</span>
              <Segmented value={radius} onChange={setRadius} options={RADII.map((r) => ({ value: r, label: `${r} km` }))} />
            </div>
          </div>
        ) : (
          <form onSubmit={submitCep} className="space-y-2">
            <p className="flex items-start gap-2 text-sm text-muted">
              <LocateOff className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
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
            {cepError && <p className="text-sm text-bad" role="alert">{cepError}</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {geo !== "unsupported" && <button type="button" className="font-semibold text-accent" onClick={askBrowser}>Usar minha localização</button>}
              {showCep && origin && <button type="button" className="font-semibold text-muted" onClick={() => setShowCep(false)}>Cancelar</button>}
            </div>
            <p className="text-xs text-muted">Sua localização e seu CEP ficam só neste aparelho, apenas enquanto a tela está aberta.</p>
          </form>
        )}
      </section>

      {/* Busca, categorias e filtros */}
      <div className="px-5 pt-5">
        <label className="relative block">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted/70" />
          <input type="search" aria-label="Buscar loja ou recompensa" placeholder="Buscar loja ou recompensa"
            className="h-[52px] w-full rounded-full bg-surface pl-12 pr-4 text-fg shadow-sm ring-1 ring-line placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {cats.length > 0 && (
        <div role="group" aria-label="Categorias" className="no-scrollbar mt-4 flex gap-4 overflow-x-auto px-5 pb-1">
          {([ALL, ...cats.map((c) => c.id)] as (CategoryId | typeof ALL)[]).map((id) => {
            const active = cat === id;
            const label = id === ALL ? "Todas" : SYSTEM_CATEGORIES.find((c) => c.id === id)!.label;
            return (
              <button key={id} type="button" aria-pressed={active} onClick={() => setCat(id)} className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
                <span className={cn("grid h-16 w-16 place-items-center rounded-full transition", active ? "bg-brand-500 shadow-glow" : CATEGORY_ICON[id].bg)}>
                  {active ? <CategoryIcon id={id} className="h-7 w-7 !text-navy" /> : <CategoryIcon id={id} />}
                </span>
                <span className={cn("w-full text-center text-xs leading-tight", active ? "font-bold text-fg" : "font-semibold text-muted")}>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 px-5" role="group" aria-label="Filtros">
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
            className={cn("inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition", onlyFav ? "bg-rose-500 text-white ring-rose-500" : "bg-surface text-fg ring-line")}>
            <Heart className={cn("h-4 w-4", onlyFav ? "fill-white" : "fill-rose-500 text-rose-500")} aria-hidden /> Favoritas
          </button>
        )}
      </div>

      <div className="dash-brand mx-5 mt-6" aria-hidden />

      {/* Seus prêmios: só lojas onde o cliente tem selos, em linhas */}
      {showPrizes && (
        <section aria-labelledby="prizes-t" className="mt-5 px-5">
          <h2 id="prizes-t" className="text-lg font-bold">Seus prêmios</h2>
          <p className="mb-2 text-sm text-muted">O que você já pode resgatar e o que está quase lá.</p>
          <div className="relative overflow-hidden rounded-3xl bg-surface ring-1 ring-line">
          <CornerStars />
          <ul className="divide-y divide-line">
            {shownPrizes.map((p) => (
              <li key={p.reward.id}><RewardLine slug={p.store.restaurant.slug} reward={p.reward} status={p.status} missing={p.missing}
                color={p.store.restaurant.brand_color} storeName={p.store.restaurant.name} /></li>
            ))}
          </ul>
          </div>
          {prizes.length > PRIZES_SHOWN && (
            <button type="button" className="mt-2 w-full rounded-2xl py-2 text-sm font-semibold text-accent" onClick={() => setAllPrizes((v) => !v)}>
              {allPrizes ? "Ver menos" : `Ver todos (${prizes.length})`}
            </button>
          )}
        </section>
      )}

      {showPrizes && <div className="dash-brand mx-5 mt-6" aria-hidden />}

      {/* Lugares: cada loja em um bloco, com as recompensas dela */}
      <section aria-labelledby="places-t" className="mt-5 px-5 pb-6">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="places-t" className="text-lg font-bold">Lugares</h2>
          {data && <span className="text-sm text-muted">{plural(list.length, "lugar", "lugares")}</span>}
        </div>

        {loading && !data ? (
          <div className="space-y-4">{[0, 1].map((i) => <Skeleton key={i} className="h-48" />)}</div>
        ) : error ? (
          <EmptyState icon={<Store />} title="Não foi possível carregar" text="Verifique a internet." action={<button className="font-semibold text-accent" onClick={() => reload()}>Tentar de novo</button>} />
        ) : list.length === 0 && farther.length === 0 ? (
          anyFilter ? (
            <EmptyState icon={<Store />} title="Nenhum lugar com esses filtros" text={q ? `Nada com "${q.trim()}" no nome da loja ou da recompensa.` : "Tente tirar algum filtro."}
              action={<Button variant="soft" onClick={clearFilters}>Limpar filtros</Button>} />
          ) : (
            <EmptyState icon={<Store />} title="Nenhum lugar ainda" text="Assim que lojas entrarem no Stamply, elas aparecem aqui." />
          )
        ) : (
          <>
            {origin && list.length === 0 && <p className="mb-3 rounded-2xl bg-surface p-4 text-sm text-muted ring-1 ring-line">Nenhum lugar a até {radius} km.</p>}
            <div className="space-y-4">{list.map((s) => <PlaceBlock key={s.id} s={s} now={now} />)}</div>
            {farther.length > 0 && (
              <>
                <h3 className="mb-3 mt-6 text-sm font-bold uppercase tracking-wide text-muted">Mais longe ou sem endereço</h3>
                <div className="space-y-4">{farther.map((s) => <PlaceBlock key={s.id} s={s} now={now} />)}</div>
              </>
            )}
          </>
        )}
      </section>
    </Page>
  );
}

type Place = StoreCard & { km: number | null; hitIds: string[]; id: string };

function PlaceBlock({ s, now }: { s: Place; now: Date }) {
  const r = s.restaurant;
  const { rows, more } = storeRewardRows(s, s.hitIds);
  const st = r.opening_schedule ? openStatus(r.opening_schedule, now, r.timezone || "America/Sao_Paulo") : null;
  return (
    <article aria-label={r.name} className="relative overflow-hidden rounded-3xl bg-surface shadow-sm ring-1 ring-line">
      <CornerStars />
      <Link to={`/app/loja/${r.slug}`} className="flex items-center gap-3 p-4">
        <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl ring-1 ring-line">
          <Photo src={r.logo_url} alt={`Logo ${r.name}`} color={r.brand_color} className="object-contain p-1"
            fallback={<span className="font-display text-sm font-bold">{initials(r.name)}</span>} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold leading-tight">{r.name}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            <span>{categoryLabel(r.category)}</span>
            {s.km !== null && <span>· {distanceLabel(s.km)}</span>}
            {st && <span className={st.open ? "text-ok" : ""}>· {st.open ? "Aberto" : "Fechado"}</span>}
            {s.balance && <span className="font-semibold text-fg">· {plural(s.balance.balance, "selo", "selos")}</span>}
          </p>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted/70" />
      </Link>
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((x) => (
          <li key={x.reward.id} className={x.highlight ? "bg-brand-500/10" : ""}>
            <RewardLine slug={r.slug} reward={x.reward} status={x.status} missing={s.balance ? x.missing : null} color={r.brand_color} />
          </li>
        ))}
      </ul>
      {more > 0 && <Link to={`/app/loja/${r.slug}`} className="block border-t border-line px-4 py-2.5 text-sm font-semibold text-accent">+{plural(more, "recompensa", "recompensas")}</Link>}
    </article>
  );
}

/** Linha de recompensa (estilo lista de delivery): foto pequena, nome, loja, custo e situação. */
function RewardLine({ slug, reward, status, missing, color, storeName }: {
  slug: string; reward: Reward; status: RewardStatus; missing: number | null; color: string; storeName?: string;
}) {
  const state = status === "out_of_stock" ? { t: "Esgotada", c: "text-muted" }
    : status === "ready" && missing !== null ? { t: "Pode resgatar", c: "text-ok" }
    : missing !== null ? { t: missing === 1 ? "Falta 1 selo" : `Faltam ${missing} selos`, c: "text-muted" }
    : { t: "Junte selos para ganhar", c: "text-muted" };
  return (
    <Link to={`/app/loja/${slug}?recompensa=${reward.id}`} className="flex items-center gap-3 px-4 py-3">
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
        <Photo src={reward.image_url} alt={reward.name} color={color} className="h-full w-full object-cover" fallback={<Gift className="h-5 w-5" />} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{reward.name}</p>
        {storeName && <p className="truncate text-xs text-muted">{storeName}</p>}
        <p className={cn("text-xs font-semibold", state.c)}>{state.t}</p>
      </div>
      <span className="shrink-0 rounded-full bg-subtle px-2.5 py-1 text-xs font-bold text-fg">{plural(reward.stamps_cost, "selo", "selos")}</span>
    </Link>
  );
}

/** Estrelas do selo, pequenas, nos cantos de cima do card (decorativas). */
function CornerStars() {
  return (
    <>
      <Star className="pointer-events-none absolute right-3 top-3 h-3 w-3 fill-brand-500 text-brand-500" aria-hidden />
      <Star className="pointer-events-none absolute right-7 top-5 h-2 w-2 fill-brand-300 text-brand-300" aria-hidden />
    </>
  );
}
