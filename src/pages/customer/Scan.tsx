import { useEffect, useRef, useState, type FormEvent } from "react";
import { cardSize, stampsText } from "@/lib/cardGoal";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, Gift, Keyboard, RotateCcw, Star, XCircle } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { saleError, techError } from "@/lib/errors";
import { faltam, plural } from "@/lib/format";
import { QRScanner } from "@/components/QRScanner";
import { syncWallet } from "@/lib/wallet";
import { Button } from "@/components/ui";
import { StampGrid } from "@/components/StampGrid";
import { Seal } from "@/components/Seal";
import { Confetti, SuccessMark } from "@/components/Celebrate";
import { PushPrompt } from "@/components/PushPrompt";
import { InstallInvite } from "@/components/InstallApp";
import { useAuth } from "@/auth/AuthProvider";
import { notifyRewardUnlocked } from "@/lib/push";

interface ClaimOk {
  ok: true;
  stamps_added: number;
  bonus_stamps?: number;
  balance: number;
  stamps_required: number;
  restaurant: { id: string; name: string; brand_color: string };
  reward_unlocked: boolean;
  unlocked_rewards: { id: string; name: string; stamps_cost: number }[];
  next_reward: { name: string; missing: number } | null;
}
type ClaimRes = ClaimOk | { ok: false; error: string; used_by_you?: boolean };

// evita leitura dupla do mesmo código (StrictMode, toque duplo, câmera lendo 2x)
const inFlight = new Map<string, Promise<ClaimRes>>();
function claim(code: string) {
  const k = code.trim();
  if (!inFlight.has(k)) {
    const p = rpc<ClaimRes>("claim_sale_qr", { p_code: k });
    inFlight.set(k, p);
    // Só deduplica enquanto a requisição está em andamento (cliques simultâneos).
    // Depois de responder, o próximo envio vai ao servidor e recebe a recusa real.
    const clear = () => inFlight.delete(k);
    p.then(clear, clear);
  }
  return inFlight.get(k)!;
}

type State = { s: "scan" } | { s: "busy" } | { s: "ok"; r: ClaimOk } | { s: "err"; code: string; usedByYou?: boolean; tech?: string };

export default function Scan() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [st, setSt] = useState<State>({ s: "scan" });
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const linkCode = useRef(params.get("c"));

  const run = async (text: string) => {
    setSt({ s: "busy" });
    try {
      const r = await claim(text);
      if (r.ok) {
        if (navigator.vibrate) navigator.vibrate([40, 60, 120]);
        // marca o primeiro selo: libera os convites de avisos e de instalação
        localStorage.setItem("stamply.hasStamp", "1");
        // prêmio liberado: aviso no celular (o servidor confere o saldo e o limite de 1 por dia)
        if (r.reward_unlocked && user) notifyRewardUnlocked(user.id, r.restaurant.id);
        syncWallet(r.restaurant.id);
        setSt({ s: "ok", r });
      } else setSt({ s: "err", code: r.error, usedByYou: r.used_by_you });
    } catch (e) {
      setSt({ s: "err", code: "tech", tech: techError(e) });
    }
  };

  // veio pelo link do QR (câmera nativa do celular)
  useEffect(() => {
    if (linkCode.current) {
      const c = linkCode.current;
      linkCode.current = null;
      setParams({}, { replace: true });
      run(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitManual = (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length >= 6) run(code);
  };

  const reset = () => {
    setCode("");
    setManual(false);
    setSt({ s: "scan" });
  };

  return (
    <div className="min-h-[100svh] bg-ink-900 pb-28 text-white">
      <div className="mx-auto max-w-xl px-5 pt-5 safe-t">
        <div className="flex items-center justify-between">
          <button onClick={() => nav(-1)} className="flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-white/75"><ArrowLeft className="h-5 w-5" /> Voltar</button>
          {st.s === "scan" && (
            <button onClick={() => setManual((m) => !m)} className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-brand-300">
              <Keyboard className="h-4 w-4" /> {manual ? "Usar câmera" : "Digitar código"}
            </button>
          )}
        </div>

          {st.s === "scan" && (
            <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <h1 className="mt-4 text-[26px] font-bold text-white">Escanear QR de venda</h1>
              <p className="mt-1 text-white/65">Aponte para o QR que o atendente mostrou depois do pagamento.</p>
              {manual ? (
                <form onSubmit={submitManual} className="mt-6">
                  <label htmlFor="code" className="mb-2 block text-sm font-semibold text-white/80">Código de 8 caracteres (abaixo do QR)</label>
                  <input id="code" autoFocus autoCapitalize="characters" autoComplete="off" maxLength={80}
                    className="h-16 w-full rounded-2xl bg-surface/10 px-4 text-center font-display text-2xl font-bold uppercase tracking-[0.3em] text-white placeholder:text-white/25 focus:outline-none focus:ring-4 focus:ring-brand-500/50"
                    placeholder="ABCD2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                  <Button type="submit" size="lg" className="mt-4 w-full" disabled={code.trim().length < 6}>Receber selos</Button>
                </form>
              ) : (
                <QRScanner className="mt-6" onResult={run} />
              )}
            </motion.div>
          )}

          {st.s === "busy" && (
            <motion.div key="busy" className="grid h-[60svh] place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="text-center">
                <motion.div className="mx-auto w-fit" animate={{ scale: [1, 0.86, 1], rotate: [0, -10, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}>
                  <Seal size={88} color="#FF7A00"><Star className="h-9 w-9 fill-navy text-navy" /></Seal>
                </motion.div>
                <p className="mt-4 text-white/75">Validando o QR…</p>
              </div>
            </motion.div>
          )}

          {st.s === "ok" && (
            <motion.div key="ok" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="pt-6">
              {st.r.reward_unlocked && <Confetti />}
              <div className="ticket-wrap">
                <div className="ticket bg-surface p-0 text-fg" style={{ ["--notch-y" as string]: "196px" }}>
                  <div className="flex h-[196px] flex-col items-center justify-center px-6 text-center">
                    <SuccessMark size={76} />
                    <p className="mt-3 font-display text-3xl font-extrabold text-accent">+{plural(st.r.stamps_added, "selo", "selos")}</p>
                    {!!st.r.bonus_stamps && <p className="text-sm font-semibold text-accent">+{plural(st.r.bonus_stamps, "selo", "selos")} de bônus</p>}
                    <p className="text-muted">em {st.r.restaurant.name}</p>
                  </div>
                  <div className="mx-6 border-t-2 border-dashed border-line" />
                  <div className="p-6">
                    <StampGrid total={cardSize(st.r.stamps_required)} filled={st.r.balance} fresh={st.r.stamps_added + (st.r.bonus_stamps ?? 0)} />
                    <p className="mt-4 text-center font-semibold">Agora você tem {stampsText(st.r.balance, cardSize(st.r.stamps_required))}</p>
                    {st.r.reward_unlocked ? (
                      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-4 rounded-2xl bg-brand-500 p-4 text-center text-navy">
                        <Gift className="mx-auto h-7 w-7" />
                        <p className="mt-1 font-display text-lg font-bold">Recompensa liberada!</p>
                        <p className="text-sm">{st.r.unlocked_rewards.map((r) => r.name).join(", ")}</p>
                      </motion.div>
                    ) : st.r.next_reward ? (
                      <p className="mt-1 text-center text-sm text-muted">{faltam(st.r.next_reward.missing)} para {st.r.next_reward.name}</p>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Button variant="ghost" className="whitespace-nowrap bg-white/10 !px-3 text-white hover:bg-white/15" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Escanear outro</Button>
                <Link to="/app/selos" className="inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-brand-500 font-semibold text-navy">
                  {st.r.reward_unlocked ? "Resgatar" : "Meus selos"}
                </Link>
              </div>
              {user && <PushPrompt customerId={user.id} />}
              <InstallInvite />
            </motion.div>
          )}

          {st.s === "err" && (
            <motion.div key="err" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="pt-10">
              {(() => {
                const v =
                  st.code === "tech"
                    ? { title: "Sem conexão", text: st.tech ?? "", tone: "error" as const }
                    : st.code === "already_used" && st.usedByYou
                    ? { title: "Você já recebeu estes selos", text: "Este QR já foi usado na sua conta. Eles estão em Meus selos.", tone: "warn" as const }
                    : saleError(st.code);
                const Icon = v.tone === "warn" ? AlertTriangle : XCircle;
                return (
                  <div className="coupon-edge rounded-none bg-surface px-6 py-10 text-center text-fg">
                    <motion.div initial={{ rotate: -12, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 12 }}>
                      <Icon className={`mx-auto h-14 w-14 ${v.tone === "warn" ? "text-amber-500" : "text-red-500"}`} />
                    </motion.div>
                    <h2 className="mt-4 text-2xl font-bold">{v.title}</h2>
                    <p className="mx-auto mt-2 max-w-xs text-muted">{v.text}</p>
                  </div>
                );
              })()}
              <Button size="lg" className="mt-6 w-full" onClick={reset} icon={<RotateCcw className="h-5 w-5" />}>Tentar de novo</Button>
            </motion.div>
          )}
      </div>
    </div>
  );
}
