import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { syncWallet } from "@/lib/wallet";
import { ArrowLeft, Clock, Gift, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase, rpc } from "@/lib/supabase";
import { redemptionQrUrl } from "@/lib/config";
import { errorText, techError } from "@/lib/errors";
import { plural, when } from "@/lib/format";
import type { Redemption } from "@/lib/types";
import { Button, EmptyState, Page, Spinner } from "@/components/ui";
import { Countdown } from "@/components/Countdown";
import { Confetti, SuccessMark } from "@/components/Celebrate";
import { ReviewPrompt } from "@/components/ReviewPrompt";

type Row = Redemption & { restaurants: { name: string; brand_color: string; slug: string } | null };

export default function RedeemScreen() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [row, setRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("redemptions").select("*, restaurants(name, brand_color, slug)").eq("id", id).maybeSingle();
    setRow((data as Row) ?? null);
    setLoading(false);
    return data as Row | null;
  }, [id]);

  useEffect(() => {
    load();
    // confirmação em tempo real + checagem periódica de segurança
    const ch = supabase
      .channel("redemption-" + id)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "redemptions", filter: `id=eq.${id}` }, (p) =>
        setRow((r) => (r ? { ...r, ...(p.new as Redemption) } : r))
      )
      .subscribe();
    const poll = setInterval(load, 6000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
  }, [id, load]);

  // mantém a tela acesa enquanto o QR está aberto
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (row?.status === "pending" && wl) wl.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => {
      lock?.release().catch(() => undefined);
    };
  }, [row?.status]);

  useEffect(() => {
    if (row?.status !== "confirmed") return;
    if (navigator.vibrate) navigator.vibrate([60, 80, 160]);
    syncWallet(row.restaurant_id);
    supabase.from("stamp_balances").select("balance").eq("program_id", row.program_id).eq("customer_id", row.customer_id).maybeSingle()
      .then(({ data }) => setBalance((data as { balance: number } | null)?.balance ?? null));
  }, [row?.status, row?.program_id, row?.customer_id]);

  if (loading) return <div className="grid h-[70svh] place-items-center"><Spinner /></div>;
  if (!row) return <div className="p-5"><EmptyState icon={<Gift />} title="Resgate não encontrado" action={<Link to="/app/selos" className="font-semibold text-accent">Meus selos</Link>} /></div>;

  const expired = row.status === "expired" || (row.status === "pending" && new Date(row.expires_at).getTime() <= Date.now());
  const color = row.restaurants?.brand_color ?? "#FF7A00";

  const again = async () => {
    if (!row.reward_id) return;
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; id?: string; error?: string }>("create_redemption", { p_reward_id: row.reward_id });
      if (!r.ok) return toast.error(errorText(r.error ?? ""));
      nav(`/app/resgate/${r.id}`, { replace: true });
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    await rpc("cancel_redemption", { p_id: row.id }).catch(() => undefined);
    setBusy(false);
    toast("Resgate cancelado. Nenhum selo foi descontado.");
    nav(row.restaurants ? `/app/loja/${row.restaurants.slug}` : "/app/selos", { replace: true });
  };

  return (
    <Page className="px-5 pt-3 safe-t">
      <button onClick={() => nav(-1)} className="flex min-h-[44px] items-center gap-2 rounded-xl px-1 font-medium text-muted"><ArrowLeft className="h-5 w-5" /> Voltar</button>

      <AnimatePresence mode="wait">
        {row.status === "confirmed" ? (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="pt-6 text-center">
            <Confetti />
            <div className="flex justify-center"><SuccessMark size={110} /></div>
            <h1 className="mt-5 text-3xl font-extrabold">Resgate confirmado!</h1>
            <p className="mt-2 text-lg text-muted">Aproveite seu <b>{row.reward_name}</b> no {row.restaurants?.name}.</p>
            <div className="coupon-edge mx-auto mt-6 max-w-sm bg-surface px-6 py-5 text-sm text-muted">
              <p>{plural(row.stamps_cost, "selo descontado", "selos descontados")} · {when(row.confirmed_at)}</p>
              {balance !== null && <p className="mt-1 font-semibold text-fg">Saldo atual: {plural(balance, "selo", "selos")}</p>}
            </div>
            <div className="mx-auto mt-6 max-w-sm text-left">
              <ReviewPrompt redemptionId={row.id} rewardName={row.reward_name} verify />
            </div>
            <Link to="/app/selos" className="mt-8 inline-flex min-h-[50px] items-center rounded-2xl bg-head px-6 font-semibold text-white">Ver meus selos</Link>
          </motion.div>
        ) : row.status === "cancelled" ? (
          <motion.div key="c" className="pt-10"><EmptyState icon={<XCircle />} title="Resgate cancelado" text="Nenhum selo foi descontado." action={<Button onClick={again} loading={busy}>Gerar novo QR</Button>} /></motion.div>
        ) : expired ? (
          <motion.div key="e" className="pt-10"><EmptyState icon={<Clock />} title="QR expirado" text="O QR de resgate vale 15 minutos e nenhum selo foi descontado. Gere outro quando estiver no caixa." action={<Button onClick={again} loading={busy}>Gerar novo QR</Button>} /></motion.div>
        ) : (
          <motion.div key="qr" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="pt-2">
            <h1 className="text-center text-2xl font-bold">Mostre ao atendente</h1>
            <p className="text-center text-muted">{row.restaurants?.name}</p>
            <div className="ticket-wrap mt-5">
              <div className="ticket bg-surface" style={{ ["--notch-y" as string]: "96px" }}>
                <div className="flex h-24 items-center gap-3 px-6">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl text-white" style={{ background: color }}><Gift className="h-6 w-6" /></div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-bold">{row.reward_name}</p>
                    <p className="text-sm text-muted">{plural(row.stamps_cost, "selo", "selos")} · uso único</p>
                  </div>
                </div>
                <div className="mx-6 border-t-2 border-dashed border-line" />
                <div className="flex flex-col items-center p-6">
                  <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="rounded-3xl bg-surface p-3 ring-4 ring-brand-500/20">
                    <QRCodeSVG value={redemptionQrUrl(row.token)} size={220} level="M" fgColor="#1F2A44" marginSize={1} />
                  </motion.div>
                  <p className="mt-4 text-sm text-muted">ou informe o código</p>
                  <p className="font-display text-4xl font-extrabold tracking-[0.25em] text-fg">{row.code}</p>
                  <Countdown className="mt-5" until={row.expires_at} total={15 * 60 * 1000} onEnd={load} />
                  <p className="mt-4 flex items-center gap-2 text-sm text-muted">
                    <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-500" /></span>
                    Aguardando confirmação do caixa
                  </p>
                </div>
              </div>
            </div>
            <Button variant="ghost" className="mt-4 w-full" onClick={cancel} loading={busy}>Cancelar resgate</Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  );
}
