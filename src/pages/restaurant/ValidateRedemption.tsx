import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Camera, Gift, Keyboard, RotateCcw, Stamp, XCircle } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase, rpc } from "@/lib/supabase";
import { redeemError, techError } from "@/lib/errors";
import { useLoad, useNow } from "@/lib/useLoad";
import { loadNames } from "@/lib/restaurantData";
import { faltam, plural } from "@/lib/format";
import { scanKind } from "@/lib/scanKind";
import { syncWalletCard } from "@/lib/wallet";
import type { Redemption } from "@/lib/types";
import { Button, Page, PageHeader, Segmented, Spinner } from "@/components/ui";
import { QRScanner } from "@/components/QRScanner";
import { SuccessMark } from "@/components/Celebrate";

type ConfirmRes =
  | { ok: true; reward_name: string; stamps_cost: number; balance: number; customer_name: string; voucher?: boolean }
  | { ok: false; error: string; missing?: number };

type CardInfo = { customer_name: string; balance: number; stamped_today: boolean; pending: { code: string; reward_name: string; expires_at: string }[] };
type LookupRes = ({ ok: true } & CardInfo) | { ok: false; error: string };
type StampRes = { ok: true; balance: number; customer_name: string } | { ok: false; error: string };

type State = { s: "idle" } | { s: "busy" }
  | { s: "card"; text: string; info: CardInfo; asking: boolean }
  | { s: "stamped"; name: string; balance: number } | { s: "ok"; r: Extract<ConfirmRes, { ok: true }> } | { s: "err"; code: string; tech?: string; missing?: number };

export default function ValidateRedemption() {
  const { restaurant } = useAuth();
  const [mode, setMode] = useState<"camera" | "code">("camera");
  const [code, setCode] = useState("");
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

  const confirm = async (value: string, card?: string) => {
    if (lock.current) return; // um clique por vez; o banco também garante débito único
    lock.current = true;
    setSt({ s: "busy" });
    try {
      let r = await rpc<ConfirmRes>("confirm_redemption", { p_code: value });
      // não é resgate de selos: pode ser vale de cartela de campanha (código de 7 letras)
      if (!r.ok && r.error === "not_found") {
        const v = await rpc<ConfirmRes>("confirm_campaign_voucher", { p_code: value });
        if (v.ok || v.error !== "not_found") r = v;
      }
      if (r.ok) {
        if (navigator.vibrate) navigator.vibrate([50, 60, 120]);
        if (card && restaurant) syncWalletCard(restaurant.id, card);
        setSt({ s: "ok", r });
      } else setSt({ s: "err", code: r.error, missing: r.missing });
      pending.reload(true);
    } catch (e) {
      setSt({ s: "err", code: "tech", tech: techError(e) });
    } finally {
      lock.current = false;
    }
  };

  // câmera: o QR pode ser um resgate, o cartão da carteira ou outra coisa
  const onScan = async (text: string) => {
    const k = scanKind(text);
    if (k.kind === "redeem") return confirm(k.code);
    if (k.kind === "unknown") return setSt({ s: "err", code: "unknown_qr" });
    if (k.kind === "old_card") return setSt({ s: "err", code: "old_card" });
    if (lock.current) return;
    lock.current = true;
    setSt({ s: "busy" });
    try {
      const r = await rpc<LookupRes>("lookup_wallet_card", { p_text: text });
      setSt(r.ok ? { s: "card", text, info: r, asking: false } : { s: "err", code: r.error });
    } catch (e) {
      setSt({ s: "err", code: "tech", tech: techError(e) });
    } finally {
      lock.current = false;
    }
  };

  const giveStamp = async (text: string) => {
    if (lock.current) return;
    lock.current = true;
    setSt({ s: "busy" });
    try {
      const r = await rpc<StampRes>("give_stamp_from_card", { p_text: text });
      if (r.ok) {
        if (navigator.vibrate) navigator.vibrate([50, 60, 120]);
        if (restaurant) syncWalletCard(restaurant.id, text);
        setSt({ s: "stamped", name: r.customer_name, balance: r.balance });
      } else setSt({ s: "err", code: r.error });
    } catch (e) {
      setSt({ s: "err", code: "tech", tech: techError(e) });
    } finally {
      lock.current = false;
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length >= 4) confirm(code.trim());
  };

  const reset = () => {
    setCode("");
    setSt({ s: "idle" });
  };

  return (
    <Page>
      <PageHeader title="Validar resgate" subtitle="Leia o QR de resgate ou o QR do cartão na carteira do celular, ou digite o código (6 letras e números; vales de cartela de campanha têm 7). Os selos são descontados uma única vez." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card p-5 sm:p-6">
          <AnimatePresence mode="wait">
            {st.s === "idle" && (
              <motion.div key="in" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Segmented value={mode} onChange={setMode} options={[{ value: "camera", label: "Câmera" }, { value: "code", label: "Digitar código" }]} />
                {mode === "camera" ? (
                  <QRScanner className="mt-5" onResult={onScan} />
                ) : (
                  <form onSubmit={submit} className="mt-5">
                    <label htmlFor="rc" className="label">Código do resgate</label>
                    <input id="rc" autoFocus autoComplete="off" maxLength={80}
                      className="input h-16 text-center font-display text-3xl font-bold uppercase tracking-[0.35em]"
                      placeholder="ABC123" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                    <Button type="submit" size="lg" className="mt-4 w-full" disabled={code.trim().length < 4}>Confirmar resgate</Button>
                  </form>
                )}
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-400">
                  {mode === "camera" ? <Camera className="h-4 w-4" /> : <Keyboard className="h-4 w-4" />}
                  O código fica abaixo do QR na tela do cliente.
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
                <p className="text-sm font-semibold uppercase tracking-wide text-ink-400">Cartão da carteira</p>
                <h2 className="mt-1 text-2xl font-bold">{st.info.customer_name}</h2>
                <p className="text-ink-500">Saldo: {plural(st.info.balance, "selo", "selos")}</p>

                <div className="mt-5 rounded-2xl bg-ink-50 p-4">
                  {st.info.stamped_today ? (
                    <p className="text-sm text-ink-500">Este cliente já ganhou o selo pelo cartão hoje. Para mais selos, use o QR de venda.</p>
                  ) : st.asking ? (
                    <>
                      <p className="font-semibold">Dar 1 selo para {st.info.customer_name}?</p>
                      <p className="text-sm text-ink-500">Confirme só se o cliente fez uma compra agora. Vale 1 por dia pelo cartão.</p>
                      <div className="mt-3 flex gap-2">
                        <Button variant="dark" onClick={() => giveStamp(st.text)}>Confirmar selo</Button>
                        <Button variant="ghost" onClick={() => setSt({ ...st, asking: false })}>Cancelar</Button>
                      </div>
                    </>
                  ) : (
                    <Button variant="dark" icon={<Stamp className="h-5 w-5" />} onClick={() => setSt({ ...st, asking: true })}>Dar 1 selo</Button>
                  )}
                </div>

                <h3 className="mt-5 font-bold">Resgate pendente</h3>
                {st.info.pending.length === 0 ? (
                  <p className="text-sm text-ink-400">Nenhum resgate aberto por este cliente.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {st.info.pending.map((p) => (
                      <li key={p.code} className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3">
                        <Gift className="h-5 w-5 shrink-0 text-brand-500" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{p.reward_name}</p>
                          <p className="font-mono text-sm text-ink-500">{p.code}</p>
                        </div>
                        <Button size="sm" variant="dark" aria-label={`Confirmar resgate de ${p.reward_name}`} onClick={() => confirm(p.code, st.text)}>Confirmar</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <Button className="mt-6" variant="ghost" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Ler outro QR</Button>
              </motion.div>
            )}
            {st.s === "stamped" && (
              <motion.div key="stamped" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-4 text-center">
                <div className="flex justify-center"><SuccessMark size={100} /></div>
                <h2 className="mt-4 text-2xl font-bold">Selo dado</h2>
                <p className="mt-2 text-ink-600">para <b>{st.name}</b> · saldo agora: {st.balance}</p>
                <Button className="mt-6" variant="dark" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Ler outro QR</Button>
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
              <motion.div key="err" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="py-6 text-center">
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
          </AnimatePresence>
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
