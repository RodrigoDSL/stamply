import { useEffect, useRef, useState } from "react";
import { StoreMenu } from "@/components/DiscoverCards";
import { SectionTabs } from "@/components/SectionTabs";
import { StoreChallenges } from "@/components/StoreChallenges";
import { StoreCampaignCards } from "@/components/StoreCampaignCards";
import { BlockHeader } from "@/components/StoreBlock";
import { sectionOrder, type StoreSection } from "@/lib/storeSections";
import { TierProgress } from "@/components/TierBadge";
import type { MyTier } from "@/lib/tiers";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { RewardDetails } from "@/components/RewardDetails";
import { rewardStatus } from "@/lib/rewardStatus";
import { ReferFriend } from "@/components/ReferFriend";
import { motion } from "framer-motion";
import { ArrowLeft, Clock, Heart, Navigation, Share2, Gift, Instagram, Lock, MapPin, Phone, QrCode, Sparkles, Ticket as TicketIcon, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { useFavorites } from "@/lib/favorites";
import { directionsUrl, storeShareUrl } from "@/lib/storeLinks";
import { previewBalance, type PreviewStage } from "@/lib/storePreview";
import { loadStore, loadStoreMenu } from "@/lib/customerData";
import { cardGoal } from "@/lib/cardGoal";
import { rpc } from "@/lib/supabase";
import { StoreCardSheet } from "@/components/StoreCardSheet";
import { syncWalletIfChanged } from "@/lib/wallet";
import { errorText, techError } from "@/lib/errors";
import { useLoad } from "@/lib/useLoad";
import { faltam, plural } from "@/lib/format";
import { Button, EmptyState, Page, Sheet, Skeleton } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { Progress, StampGrid } from "@/components/StampGrid";
import { TicketCard } from "@/components/Ticket";
import { CountTo, SealBackdrop } from "@/components/Seal";
import type { Reward } from "@/lib/types";
import { DAY_LONG, dayHoursText, openStatus, WEEK_DISPLAY, weekdayIn } from "@/lib/openStatus";

async function share(name: string, slug: string) {
  const url = storeShareUrl(location.origin, slug);
  const text = `Junte selos e ganhe prêmios na ${name} pelo Stamply.`;
  try {
    if (navigator.share) return void (await navigator.share({ title: name, text, url }));
    await navigator.clipboard.writeText(url);
    toast.success("Link da loja copiado.");
  } catch { /* a pessoa fechou o compartilhamento */ }
}

/** Na visualização do dono, os botões do cliente só explicam: nada é gerado nem gravado. */
const demo = () => toast("Isto é só uma visualização: nada foi gerado.");

/** `preview`: o dono vendo a própria loja como cliente (StorePreview). */
export default function StorePage({ preview }: { preview?: { slug: string; stage: PreviewStage } }) {
  const params0 = useParams();
  const slug = preview?.slug ?? params0.slug ?? "";
  const { user } = useAuth();
  const fav = useFavorites(preview ? undefined : user?.id);
  const nav = useNavigate();
  const { data, loading, reload } = useLoad(() => loadStore(user!.id, slug), [user?.id, slug]);
  const tiers = useLoad(() => rpc<MyTier[]>("my_tiers").catch(() => [] as MyTier[]), [user?.id]);
  const menu = useLoad(() => (data ? loadStoreMenu(data.restaurant.id) : Promise.resolve([])), [data?.restaurant.id]);
  const limits = useLoad(
    () => {
      const ids = (data?.rewards ?? []).filter((x) => x.daily_limit != null || x.customer_daily_limit != null).map((x) => x.id);
      return ids.length
        ? rpc<{ reward_id: string; left_today: number | null; my_left_today: number | null }[]>("reward_limits_today", { p_rewards: ids }).catch(() => [])
        : Promise.resolve([]);
    },
    [data?.rewards.map((x) => x.id).join(",")]
  );
  const [pick, setPick] = useState<Reward | null>(null);
  const [miss, setMiss] = useState<Partial<Record<StoreSection, number | null>>>({});
  // detalhes da recompensa ficam na URL (?recompensa=id): o voltar do celular fecha o painel
  const [params, setParams] = useSearchParams();
  const detailId = params.get("recompensa");
  // quem abriu o painel aqui dentro volta com o histórico; quem chegou com ele aberto (vitrine, link) fica na loja
  const openedHere = useRef(false);
  const openPanel = (key: "recompensa" | "item", id: string) => { openedHere.current = true; setParams((p) => { p.set(key, id); return p; }); };
  const closePanel = (key: "recompensa" | "item") => {
    if (openedHere.current) { openedHere.current = false; return nav(-1); }
    setParams((p) => { p.delete(key); return p; }, { replace: true });
  };
  const openDetails = (id: string) => openPanel("recompensa", id);
  const closeDetails = () => closePanel("recompensa");
  const [busy, setBusy] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);

  // o que o cartão da carteira mostra: saldo, tamanho da cartela, prêmios e dados da loja
  const walletShown = data?.program
    ? JSON.stringify([data.balance?.balance ?? 0, data.program.stamps_required, data.rewards.map((x) => [x.name, x.stamps_cost, x.stock]), data.restaurant.name, data.restaurant.logo_url])
    : null;
  const storeId = data?.restaurant.id;
  useEffect(() => {
    if (!preview && user && storeId && walletShown) void syncWalletIfChanged(user.id, storeId, walletShown);
  }, [user?.id, storeId, walletShown]);

  if (loading && !data)
    return (
      <div className="space-y-4 p-5">
        <Skeleton className="h-24" />
        <Skeleton className="h-56" />
        <Skeleton className="h-40" />
      </div>
    );
  if (!data)
    return (
      <div className="p-5">
        <EmptyState icon={<TicketIcon />} title="Loja não encontrada" action={<Link className="font-semibold text-accent" to={preview ? "/restaurant/configuracoes" : "/app"}>Voltar</Link>} />
      </div>
    );

  const { restaurant: r, program, rewards, balance } = data;
  const bal = preview ? previewBalance(preview.stage, rewards) : balance?.balance ?? 0;
  // cartela = tamanho configurado pela loja; "Faltam X" = próximo prêmio (cardGoal)
  const { goal: need, next: nx, missing, allUnlocked } = cardGoal(rewards, bal, program?.stamps_required);
  // cartão: prêmio já liberado = 0; senão quanto falta para o próximo
  const order = sectionOrder({ ...miss, card: program ? (allUnlocked || rewards.some((x) => x.stamps_cost <= bal) ? 0 : missing) : null });
  const color = r.brand_color;
  // horário no fuso da LOJA; sem horário estruturado, não mostra selo de aberto/fechado
  const tz = r.timezone || "America/Sao_Paulo";
  const schedule = r.opening_schedule ?? null;
  const now = new Date();
  const status = schedule ? openStatus(schedule, now, tz) : null;
  const today = weekdayIn(now, tz);

  const redeem = async () => {
    if (!pick) return;
    if (preview) { setPick(null); return demo(); }
    setBusy(true);
    try {
      const res = await rpc<{ ok: boolean; id?: string; error?: string }>("create_redemption", { p_reward_id: pick.id });
      if (!res.ok) {
        limits.reload(true);
        return toast.error(errorText(res.error ?? ""));
      }
      nav(`/app/resgate/${res.id}`);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <div className={`sticky top-0 z-20 flex h-14 items-center bg-canvas/90 px-2 backdrop-blur safe-t ${preview ? "" : "lg:top-[68px]"}`}>
        <button onClick={() => (preview ? nav("/restaurant/configuracoes") : nav(-1))} className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 font-medium text-muted"><ArrowLeft className="h-5 w-5" /> {preview ? "Voltar ao painel" : "Voltar"}</button>
        <button onClick={() => share(r.name, r.slug)} aria-label="Compartilhar loja"
          className="ml-auto grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-subtle">
          <Share2 className="h-5 w-5" />
        </button>
        {!preview && <button onClick={() => fav.toggle(r.id)} aria-pressed={fav.isFav(r.id)} aria-label={fav.isFav(r.id) ? "Remover dos favoritos" : "Salvar nos favoritos"}
          className="grid h-11 w-11 place-items-center rounded-full text-accent hover:bg-brand-500/10">
          <Heart className="h-6 w-6" fill={fav.isFav(r.id) ? "currentColor" : "none"} />
        </button>}
      </div>

      <div className="space-y-6 px-5 pb-6">
        {/* Capa da loja com logo sobreposta */}
        <div className="overflow-hidden rounded-3xl bg-surface shadow-sm ring-1 ring-line">
          <div className="relative h-44 md:h-64">
            <Photo src={r.cover_url} alt={r.name} color={color}
              fallback={<span className="font-display text-5xl font-bold">{r.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>} />
          </div>
          <div className="relative px-5 pb-5 pt-10">
            <div className="absolute -top-8 left-5 grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-surface shadow ring-1 ring-line">
              <Photo src={r.logo_url} alt={`Logo ${r.name}`} color={color} className="p-1 object-contain"
                fallback={<span className="font-display text-lg font-bold">{r.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>} />
            </div>
            <h1 className="truncate text-2xl font-bold">{r.name}</h1>
            {status && (
              <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${status.open ? "bg-ok/10 text-ok" : "bg-subtle text-muted"}`}>
                <span className={`h-2 w-2 rounded-full ${status.open ? "bg-emerald-500" : "bg-muted/60"}`} aria-hidden />
                {status.label}
              </span>
            )}
            <p className="text-muted">{r.category}{r.city ? ` · ${r.city}` : ""}</p>
            {(() => {
              const t = tiers.data?.find((x) => x.restaurant_id === r.id && x.enabled);
              return t ? <div className="mt-3"><TierProgress t={t} /></div> : null;
            })()}
            {user && program && <Button className="mt-4 w-full" icon={<QrCode className="h-5 w-5" />} onClick={() => (preview ? demo() : setCardOpen(true))}>Mostrar meu cartão</Button>}
          </div>
        </div>

        <SectionTabs topMenu={!preview} tabs={[
          { id: "loja-cartao", label: "Cartão e prêmios" },
          ...((menu.data ?? []).length ? [{ id: "loja-cardapio", label: "Cardápio" }] : []),
          ...(r.address || r.opening_hours || schedule || r.phone || r.instagram ? [{ id: "loja-sobre", label: "Sobre a loja" }] : [])
        ]} />

        {r.description && <p className="text-muted">{r.description}</p>}

        {/* blocos: o que está mais perto de virar prêmio aparece primeiro (sectionOrder) */}
        <div id="loja-cartao" className="flex scroll-mt-32 flex-col gap-8">
        <section aria-labelledby="card-t" style={{ order: order.indexOf("card") }}>
          <BlockHeader id="card-t" icon={<Sparkles className="h-5 w-5 text-brand-500" />} title="Seu cartão"
            text={`Junte selos a cada compra e troque por recompensas${program?.name ? ` · ${program.name}` : ""}.`} />
          {program ? (
            <TicketCard
              tone="ink"
              notchAt={92}
              header={
                <div className="relative flex w-full items-center justify-between gap-3">
                  <SealBackdrop className="-right-28 -top-24 h-72 w-72 text-white/[.05]" />
                  <div>
                    <p className="text-sm text-white/70">Seus selos</p>
                    <p className="font-display text-3xl font-extrabold text-white"><CountTo value={bal} /><span className="text-lg text-white/60">{bal > need ? " selos" : ` / ${need}`}</span></p>
                  </div>
                  <div className="text-right text-sm text-white/80">
                    {nx ? <>{missing === 1 ? "Falta" : "Faltam"} <b className="text-brand-300">{plural(missing, "selo", "selos")}</b><br />para {nx.name}</> : allUnlocked ? <b className="text-brand-300">Tudo liberado!</b> : null}
                  </div>
                </div>
              }
            >
              <div className="relative mx-auto max-w-md"><StampGrid total={need} filled={bal} dark /></div>
              {program.description && <p className="mt-4 text-sm text-white/70">{program.description}</p>}
            </TicketCard>
          ) : (
            <EmptyState icon={<Gift />} title="Programa em preparação" />
          )}
          <div>
            <h3 className="mb-2 mt-5 flex items-center gap-2 font-bold"><TicketIcon className="h-4 w-4 text-brand-500" /> Troque seus selos</h3>
          {rewards.length === 0 ? (
            <EmptyState icon={<Gift />} title="Sem recompensas ativas no momento" />
          ) : (
            <ul className="space-y-3">
              {rewards.map((rw, i) => {
                const lim = (limits.data ?? []).find((x) => x.reward_id === rw.id);
                const st = rewardStatus(rw, bal, lim);
                const ok = st.ok;
                return (
                  <motion.li key={rw.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                    <div className="ticket-wrap">
                      <div className="ticket relative flex items-center gap-4 bg-surface p-4" style={{ ["--notch" as string]: "10px" }}>
                        <button type="button" onClick={() => openDetails(rw.id)} aria-label={`Ver detalhes de ${rw.name}`}
                          className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500" />
                        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl">
                          <Photo src={rw.image_url} alt={rw.name} color={ok ? color : "#9AA3B2"}
                            fallback={ok ? <Gift className="h-6 w-6" /> : <Lock className="h-5 w-5" />} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{rw.name}</p>
                          <p className="text-sm text-muted">{plural(rw.stamps_cost, "selo", "selos")}{rw.stock !== null ? ` · ${rw.stock} restantes` : ""}{lim?.left_today != null && lim.left_today > 0 ? ` · ${lim.left_today} hoje` : ""}</p>
                          {!ok && <Progress className="mt-2" value={Math.min(bal, rw.stamps_cost)} max={rw.stamps_cost} />}
                        </div>
                        {ok ? (
                          <Button size="sm" className="relative z-10" onClick={() => setPick(rw)}>Resgatar</Button>
                        ) : (
                          <span className="shrink-0 text-xs font-semibold text-muted">{st.block === "daily_limit" || st.block === "customer_daily_limit" ? "Volte amanhã" : st.block === "out_of_stock" ? "Esgotada" : faltam(st.missing)}</span>
                        )}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          )}
          </div>
        </section>

        <div className="empty:hidden" style={{ order: order.indexOf("promos") }}>
          <StoreCampaignCards brandId={r.brand_id} userId={user!.id} color={color} onMissing={(n) => setMiss((m) => ({ ...m, promos: n }))} />
        </div>

        <div className="empty:hidden" style={{ order: order.indexOf("challenges") }}>
          <StoreChallenges restaurantId={r.id} onMissing={(n) => setMiss((m) => ({ ...m, challenges: n }))} />
        </div>
        </div>

        {r.referral_enabled && (
          <ReferFriend slug={r.slug} storeName={r.name} referrerStamps={r.referral_referrer_stamps ?? 2} friendStamps={r.referral_friend_stamps ?? 1} onShare={preview && demo} />
        )}


        {(menu.data ?? []).length > 0 && (
          <section id="loja-cardapio" className="scroll-mt-32">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><UtensilsCrossed className="h-5 w-5 text-brand-500" /> Cardápio</h2>
            <StoreMenu items={menu.data!} color={color} openId={params.get("item")} onOpen={(id) => openPanel("item", id)} onClose={() => closePanel("item")} />
          </section>
        )}

        {(r.address || r.opening_hours || schedule || r.phone || r.instagram) && (
          <section id="loja-sobre" className="card scroll-mt-32 space-y-3 p-5 text-sm">
            <h2 className="text-lg font-bold">Sobre a loja</h2>
            {r.address && <p className="flex gap-3"><MapPin className="h-5 w-5 shrink-0 text-brand-500" /> {r.address}</p>}
            {directionsUrl(r) && (
              <a href={directionsUrl(r)!} target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-brand-500/10 px-4 text-sm font-semibold text-accent">
                <Navigation className="h-4 w-4" /> Como chegar
              </a>
            )}
            {schedule ? (
              <div className="flex gap-3">
                <Clock className="h-5 w-5 shrink-0 text-brand-500" />
                <ul className="flex-1 space-y-1" aria-label="Horário da semana">
                  {WEEK_DISPLAY.map((d) => (
                    <li key={d} className={`flex justify-between gap-3 ${d === today ? "font-semibold text-fg" : "text-muted"}`}>
                      <span>{DAY_LONG[d]}{d === today ? " (hoje)" : ""}</span>
                      <span className="tabular-nums">{dayHoursText(schedule, d)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              r.opening_hours && <p className="flex gap-3"><Clock className="h-5 w-5 shrink-0 text-brand-500" /> {r.opening_hours}</p>
            )}
            {r.phone && <a className="flex gap-3 font-semibold text-accent" href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}><Phone className="h-5 w-5 shrink-0" /> {r.phone}</a>}
            {r.instagram && (
              <a className="flex gap-3 font-semibold text-accent" href={`https://instagram.com/${r.instagram.replace(/^@/, "")}`} target="_blank" rel="noreferrer">
                <Instagram className="h-5 w-5 shrink-0" /> @{r.instagram.replace(/^@/, "")}
              </a>
            )}
          </section>
        )}
      </div>

      {/* ao fechar, busca o saldo: o caixa pode ter dado selos ou entregue um prêmio */}
      <StoreCardSheet open={cardOpen} onClose={() => { setCardOpen(false); reload(true); }} restaurantId={r.id} storeName={r.name} />

      <RewardDetails
        reward={pick ? null : rewards.find((x) => x.id === detailId) ?? null}
        balance={bal}
        limit={(limits.data ?? []).find((x) => x.reward_id === detailId) ?? undefined}
        color={color}
        rules={program?.description}
        onClose={closeDetails}
        onRedeem={(x) => setPick(x)}
      />

      <Sheet open={!!pick} onClose={() => setPick(null)} title="Resgatar recompensa">
        {pick && (
          <div>
            <div className="coupon-edge bg-brand-500/10 px-5 py-6 text-center">
              <Gift className="mx-auto h-10 w-10 text-brand-500" />
              <p className="mt-2 font-display text-xl font-bold">{pick.name}</p>
              <p className="text-muted">{plural(pick.stamps_cost, "selo", "selos")} · você tem {bal}</p>
            </div>
            <p className="mt-4 text-sm text-muted">
              Vamos gerar um QR de uso único que vale <b>15 minutos</b>. Os selos só são descontados quando o atendente confirmar no caixa.
            </p>
            <Button className="mt-5 w-full" size="lg" loading={busy} onClick={redeem}>Gerar QR de resgate</Button>
          </div>
        )}
      </Sheet>
    </Page>
  );
}
