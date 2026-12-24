import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Camera, Gift, Keyboard, Minus, Plus, RotateCcw, Stamp, XCircle } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase, rpc } from "@/lib/supabase";
import { redeemError, techError } from "@/lib/errors";
import { useLoad, useNow } from "@/lib/useLoad";
import { loadNames } from "@/lib/restaurantData";
import { faltam, plural } from "@/lib/format";
import { scanKind } from "@/lib/scanKind";
import { syncWalletCard } from "@/lib/wallet";
import type { Tier } from "@/lib/tiers";
import { TierBadge } from "@/components/TierBadge";
import type { Redemption } from "@/lib/types";
import { Button, Page, PageHeader, Segmented, Spinner } from "@/components/ui";
import { QRScanner } from "@/components/QRScanner";
import { SuccessMark } from "@/components/Celebrate";

type ConfirmRes =
  | { ok: true; reward_name: string; stamps_cost: number; balance: number; customer_name: string; voucher?: boolean }
  | { ok: false; error: string; missing?: number };

type CardReward = { id: string; name: string; stamps_cost: number; block: string | null };
type CardPending = { code: string; reward_id: string | null; reward_name: string; stamps_cost: number; expires_at: string };
type CardInfo = {
  kind: "card"; customer_name: string; balance: number; tier: Tier | null;
  stamped_today: boolean; visits_limit: number; rewards: CardReward[]; pending: CardPending[];
};
type RedeemInfo = { kind: "redemption" | "voucher"; code: string; reward_name: string; stamps_cost: number; balance: number; customer_name: string };
type ScanRes = ({ ok: true } & (CardInfo | RedeemInfo)) | { ok: false; error: string };
type StampRes = { ok: true; balance: number; stamps_added: number; customer_name: string } | { ok: false; error: string };

/** O que o caixa escolheu no cartão e ainda precisa confirmar. */
type Ask = { t: "stamps" } | { t: "reward"; id: string; name: string; cost: number } | { t: "pending"; code: string; name: string; cost: number };

type State = { s: "idle" } | { s: "busy" }
  | { s: "card"; text: string; info: CardInfo; ask: Ask | null }
  | { s: "redeem"; info: RedeemInfo }
  | { s: "stamped"; name: string; added: number; balance: number }
  | { s: "ok"; r: Extract<ConfirmRes, { ok: true }> } | { s: "err"; code: string; tech?: string; missing?: number };

const MAX_STAMPS = 10; // mesmo teto do banco (give_stamp_from_card)

export default function ValidateRedemption() {
  const { restaurant } = useAuth();
  const [mode, setMode] = useState<"camera" | "code">("camera");
  const [code, setCode] = useState("");
  const [stamps, setStamps] = useState(1);
  const [st, setSt] = useState<State>({ s: "idle" });
  const lock = useRef(false);
  const now = useNow(1000);

  const pending = useLoad(async () => {
    const { data, error } = await supabase
      .from("redemptions").select("*").eq("restaurant_id", restaurant!.id).eq("status", "pending")
      .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(20);
    if (error) throw error;
    const rows = (data ?? []) as Redemption[];
    return { rows, names: await loadNames(rows.map((r) => r.customer_id)) };
  }, [restaurant?.id]);

  useEffect(() => {
    if (!restaurant) return;
    const ch = supabase
      .channel("pending-" + restaurant.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "redemptions", filter: `restaurant_id=eq.${restaurant.id}` }, () => pending.reload(true))
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id]);

  // um pedido por vez: toque duplo ou câmera lendo 2x não repete a ação (o banco também garante débito único)
  const run = async (fn: () => Promise<State>) => {
    if (lock.current) return;
    lock.current = true;
    setSt({ s: "busy" });
    try {
      setSt(await fn());
    } catch (e) {
      setSt({ s: "err", code: "tech", tech: techError(e) });
    } finally {
      lock.current = false;
    }
  };

  const done = (r: ConfirmRes, card?: string): State => {
    pending.reload(true);
    if (!r.ok) return { s: "err", code: r.error, missing: r.missing };
    if (navigator.vibrate) navigator.vibrate([50, 60, 120]);
    if (card && restaurant) syncWalletCard(restaurant.id, card);
    return { s: "ok", r };
  };

  // descontam selos: só são chamadas pelos botões de confirmar, nunca pela leitura
  const confirm = (code: string, card?: string) => run(async () => done(await rpc<ConfirmRes>("confirm_redemption", { p_code: code }), card));
  const confirmVoucher = (code: string) => run(async () => done(await rpc<ConfirmRes>("confirm_campaign_voucher", { p_code: code })));
  const redeemReward = (card: string, id: string) => run(async () => done(await rpc<ConfirmRes>("redeem_from_card", { p_text: card, p_reward: id }), card));

  // câmera e código digitado passam pela mesma busca: ela só mostra de quem é e o que dá para fazer
  const lookup = (raw: string, source: "camera" | "typed") => {
    const k = scanKind(raw);
    if (k.kind === "old_card") return setSt({ s: "err", code: "old_card" });
    if (k.kind === "unknown") return setSt({ s: "err", code: source === "typed" ? "bad_code" : "unknown_qr" });
    run(async () => {
      const text = raw.trim();
      const r = await rpc<ScanRes>("scan_counter_code", { p_text: text, p_source: source });
      if (!r.ok) return { s: "err", code: r.error };
      setStamps(1);
      return r.kind === "card" ? { s: "card", text, info: r, ask: null } : { s: "redeem", info: r };
    });
  };

  const giveStamps = (card: string, n: number) => run(async () => {
    const r = await rpc<StampRes>("give_stamp_from_card", { p_text: card, p_stamps: n });
    if (!r.ok) return { s: "err", code: r.error };
    if (navigator.vibrate) navigator.vibrate([50, 60, 120]);
    if (restaurant) syncWalletCard(restaurant.id, card);
    return { s: "stamped", name: r.customer_name, added: r.stamps_added, balance: r.balance };
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim()) lookup(code, "typed");
  };

  const reset = () => {
    setCode("");
    setSt({ s: "idle" });
  };

  return (
    <Page>
      <PageHeader title="Validar resgate" subtitle="Leia o QR do cartão ou do resgate, ou digite o código de 6 ou 7 letras e números. Nada é descontado antes de você confirmar." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card p-5 sm:p-6">
          {/* sem AnimatePresence mode="wait": a saída travava e o resultado (ou o erro) nunca aparecia */}
            {st.s === "idle" && (
              <motion.div key="in" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Segmented value={mode} onChange={setMode} options={[{ value: "camera", label: "Câmera" }, { value: "code", label: "Digitar código" }]} />
                {mode === "camera" ? (
                  <QRScanner className="mt-5" onResult={(t) => lookup(t, "camera")} />
                ) : (
                  <form onSubmit={submit} className="mt-5">
                    <label htmlFor="rc" className="label">Código do cliente</label>
                    <input id="rc" autoFocus autoComplete="off" maxLength={80}
                      className="input h-16 text-center font-display text-3xl font-bold uppercase tracking-[0.35em]"
                      placeholder="K7M2P9Q" aria-describedby="rc-h" value={code} onChange={(e) => setCode(e.target.value)} />
                    <Button type="submit" size="lg" className="mt-4 w-full" disabled={!code.trim()}>Buscar</Button>
                  </form>
                )}
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-400">
                  {mode === "camera" ? <Camera className="h-4 w-4" /> : <Keyboard className="h-4 w-4" />}
                  <span id="rc-h">O código fica abaixo do QR na tela do cliente: 7 no cartão, 6 no resgate.</span>
                </p>
              </motion.div>
            )}
            {st.s === "busy" && (
              <motion.div key="b" className="grid h-[360px] place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Spinner className="h-10 w-10" />
              </motion.div>
            )}
            {st.s === "card" && (
              <motion.div key="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-2">
                <p className="text-sm font-semibold text-ink-400">Cartão do cliente</p>
                <h2 className="mt-1 text-2xl font-bold">{st.info.customer_name}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-ink-500">Saldo: {plural(st.info.balance, "selo", "selos")}{st.info.tier && <TierBadge tier={st.info.tier} />}</p>
                <p className="mt-1 text-sm text-ink-400">Confira se o nome é da pessoa à sua frente.</p>

                {st.ask ? (
                  <div className="mt-5 rounded-2xl bg-brand-50 p-4" role="group" aria-label="Confirmar">
                    {st.ask.t === "stamps" ? (
                      <>
                        <p className="font-semibold">Dar {plural(stamps, "selo", "selos")} para {st.info.customer_name}?</p>
                        <p className="text-sm text-ink-500">Confirme só se o cliente fez uma compra agora.</p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold">Entregar {st.ask.name} para {st.info.customer_name}?</p>
                        <p className="text-sm text-ink-500">{st.ask.cost === 1 ? "Será descontado 1 selo" : `Serão descontados ${st.ask.cost} selos`}. O cliente recebe um aviso no app.</p>
                      </>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button variant="dark" onClick={() => {
                        const a = st.ask!;
                        if (a.t === "stamps") giveStamps(st.text, stamps);
                        else if (a.t === "reward") redeemReward(st.text, a.id);
                        else confirm(a.code, st.text);
                      }}>{st.ask.t === "stamps" ? "Confirmar selos" : "Confirmar resgate"}</Button>
                      <Button variant="ghost" onClick={() => setSt({ ...st, ask: null })}>Voltar</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h3 className="mt-5 font-bold">Dar selos</h3>
                    <div className="mt-2 rounded-2xl bg-ink-50 p-4">
                      {st.info.stamped_today ? (
                        <p className="text-sm text-ink-500">Este cliente já usou {plural(st.info.visits_limit, "visita", "visitas")} pelo cartão hoje, o limite da loja. Para mais selos, use o QR de venda.</p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1">
                            <Button size="sm" variant="ghost" aria-label="Menos um selo" disabled={stamps <= 1} onClick={() => setStamps((n) => Math.max(1, n - 1))}><Minus className="h-4 w-4" /></Button>
                            <span className="w-8 text-center font-display text-xl font-bold tabular-nums" aria-live="polite">{stamps}</span>
                            <Button size="sm" variant="ghost" aria-label="Mais um selo" disabled={stamps >= MAX_STAMPS} onClick={() => setStamps((n) => Math.min(MAX_STAMPS, n + 1))}><Plus className="h-4 w-4" /></Button>
                          </div>
                          <Button variant="dark" icon={<Stamp className="h-5 w-5" />} onClick={() => setSt({ ...st, ask: { t: "stamps" } })}>Dar {plural(stamps, "selo", "selos")}</Button>
                        </div>
                      )}
                    </div>

                    <h3 className="mt-5 font-bold">Resgatar um prêmio</h3>
                    {(() => {
                      const open = new Set(st.info.pending.map((p) => p.reward_id));
                      const rewards = st.info.rewards.filter((r) => !open.has(r.id));
                      if (!st.info.pending.length && !rewards.length) return <p className="text-sm text-ink-400">O saldo ainda não paga nenhum prêmio.</p>;
                      return (
                        <ul className="mt-2 space-y-2">
                          {st.info.pending.map((p) => (
                            <RewardRow key={p.code} name={p.reward_name} detail={`${plural(p.stamps_cost, "selo", "selos")} · pedido aberto no app`}
                              onPick={() => setSt({ ...st, ask: { t: "pending", code: p.code, name: p.reward_name, cost: p.stamps_cost } })} />
                          ))}
                          {rewards.map((r) => (
                            <RewardRow key={r.id} name={r.name} detail={r.block ? "Limite de hoje atingido" : plural(r.stamps_cost, "selo", "selos")} disabled={!!r.block}
                              onPick={() => setSt({ ...st, ask: { t: "reward", id: r.id, name: r.name, cost: r.stamps_cost } })} />
                          ))}
                        </ul>
                      );
                    })()}
                  </>
                )}
                <Button className="mt-6" variant="ghost" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Ler outro código</Button>
              </motion.div>
            )}
            {st.s === "redeem" && (
              <motion.div key="redeem" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-2">
                <p className="text-sm font-semibold text-ink-400">{st.info.kind === "voucher" ? "Vale da cartela de campanha" : "Pedido de resgate"}</p>
                <h2 className="mt-1 text-2xl font-bold">{st.info.reward_name}</h2>
                <p className="text-ink-500">para <b>{st.info.customer_name}</b></p>
                <p className="mt-2 text-sm text-ink-500">{st.info.kind === "voucher" ? "Nenhum selo será descontado." : `Custa ${plural(st.info.stamps_cost, "selo", "selos")} · saldo do cliente: ${st.info.balance}`}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button variant="dark" size="lg" onClick={() => (st.info.kind === "voucher" ? confirmVoucher(st.info.code) : confirm(st.info.code))}>Confirmar resgate</Button>
                  <Button variant="ghost" size="lg" onClick={reset}>Cancelar</Button>
                </div>
              </motion.div>
            )}
            {st.s === "stamped" && (
              <motion.div key="stamped" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-4 text-center">
                <div className="flex justify-center"><SuccessMark size={100} /></div>
                <h2 className="mt-4 text-2xl font-bold">{st.added === 1 ? "Selo dado" : `${st.added} selos dados`}</h2>
                <p className="mt-2 text-ink-600">para <b>{st.name}</b> · saldo agora: {st.balance}</p>
                <Button className="mt-6" variant="dark" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Ler outro código</Button>
              </motion.div>
            )}
            {st.s === "ok" && (
              <motion.div key="ok" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-4 text-center">
                <div className="flex justify-center"><SuccessMark size={100} /></div>
                <h2 className="mt-4 text-2xl font-bold">Resgate confirmado</h2>
                <div className="coupon-edge mx-auto mt-5 max-w-sm bg-brand-50 px-5 py-6">
                  <Gift className="mx-auto h-8 w-8 text-brand-500" />
                  <p className="mt-2 font-display text-xl font-bold">{st.r.reward_name}</p>
                  <p className="text-ink-600">para <b>{st.r.customer_name}</b></p>
                  <p className="mt-2 text-sm text-ink-500">{st.r.voucher ? "Vale da cartela de campanha: nenhum selo descontado" : <>{plural(st.r.stamps_cost, "selo descontado", "selos descontados")} · saldo agora: {st.r.balance}</>}</p>
                </div>
                <p className="mt-4 text-sm text-ink-400">O cliente já está vendo a confirmação na tela dele.</p>
                <Button className="mt-6" variant="dark" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Validar outro</Button>
              </motion.div>
            )}
            {st.s === "err" && (
              <motion.div key="err" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-6 text-center" role="alert">
                {(() => {
                  const v = st.code === "tech" ? { title: "Sem conexão", text: st.tech ?? "", tone: "error" as const } : redeemError(st.code);
                  const Icon = v.tone === "warn" ? AlertTriangle : XCircle;
                  return (
                    <>
                      <motion.div initial={{ scale: 0.6, rotate: -10 }} animate={{ scale: 1, rotate: 0 }}><Icon className={`mx-auto h-16 w-16 ${v.tone === "warn" ? "text-amber-500" : "text-red-500"}`} /></motion.div>
                      <h2 className="mt-4 text-2xl font-bold">{v.title}</h2>
                      <p className="mx-auto mt-2 max-w-sm text-ink-500">{v.text}{st.missing ? ` ${faltam(st.missing)}.` : ""}</p>
                    </>
                  );
                })()}
                <Button className="mt-6" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Tentar de novo</Button>
              </motion.div>
            )}
        </section>

        <section className="card p-5 sm:p-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-bold">Aguardando no caixa</h2>
            <span className="text-sm text-ink-400">ao vivo</span>
          </div>
          <p className="text-sm text-ink-400">Pedidos de resgate abertos pelos clientes nos últimos 15 minutos.</p>
          <ul className="mt-4 space-y-3">
            {(pending.data?.rows ?? []).filter((r) => new Date(r.expires_at).getTime() > now).map((r) => {
              const left = Math.max(0, Math.ceil((new Date(r.expires_at).getTime() - now) / 1000));
              return (
                <motion.li key={r.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-500 text-white"><Gift className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.reward_name}</p>
                    <p className="truncate text-sm text-ink-400">{pending.data?.names[r.customer_id] ?? "Cliente"} · <span className="font-mono font-semibold text-ink-600">{r.code}</span> · {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
                  </div>
                  <Button size="sm" variant="dark" onClick={() => confirm(r.code)} disabled={st.s === "busy"}>Confirmar</Button>
                </motion.li>
              );
            })}
            {pending.data && pending.data.rows.filter((r) => new Date(r.expires_at).getTime() > now).length === 0 && (
              <li className="dash-box px-4 py-8 text-center text-sm text-ink-400">Nenhum resgate aberto agora.</li>
            )}
          </ul>
          <p className="mt-4 text-xs text-ink-400">Confirme só quando o cliente estiver à sua frente: confira o código na tela dele.</p>
        </section>
      </div>
    </Page>
  );
}

function RewardRow({ name, detail, disabled, onPick }: { name: string; detail: string; disabled?: boolean; onPick: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3">
      <Gift className="h-5 w-5 shrink-0 text-brand-500" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{name}</p>
        <p className="text-sm text-ink-500">{detail}</p>
      </div>
      <Button size="sm" variant="dark" disabled={disabled} aria-label={`Resgatar ${name}`} onClick={onPick}>Resgatar</Button>
    </li>
  );
}
