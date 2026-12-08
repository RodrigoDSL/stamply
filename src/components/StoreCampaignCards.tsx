import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Gift, Stamp } from "lucide-react";
import { toast } from "sonner";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { errorText, techError } from "@/lib/errors";
import { campaignConditions, type CampaignVoucher, type StampCampaign } from "@/lib/stampCampaigns";
import { Button, Sheet } from "@/components/ui";
import { StampGrid } from "@/components/StampGrid";
import { Countdown } from "@/components/Countdown";
import { SuccessMark } from "@/components/Celebrate";
import { BlockHeader } from "@/components/StoreBlock";
import { promosMissing } from "@/lib/storeSections";

type Code = { id: string; code: string; code_expires_at: string; reward_name: string };
const fmtDay = (s: string) => new Date(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/** Cliente: cartelas de campanha da loja, com progresso e os vales ganhos. */
export function StoreCampaignCards({ brandId, userId, color, onMissing }: { brandId: string; userId: string; color: string; onMissing?: (n: number | null) => void }) {
  const data = useLoad(async () => {
    const { data: cs } = await supabase.from("stamp_campaigns").select("*").eq("brand_id", brandId).eq("is_active", true).order("created_at");
    const campaigns = (cs ?? []) as StampCampaign[];
    if (!campaigns.length) return { campaigns, balances: {} as Record<string, number>, vouchers: [] as CampaignVoucher[] };
    const ids = campaigns.map((c) => c.id);
    const [b, v] = await Promise.all([
      supabase.from("campaign_balances").select("campaign_id, balance").eq("customer_id", userId).in("campaign_id", ids),
      supabase.from("campaign_vouchers").select("*").eq("customer_id", userId).eq("status", "available")
        .gt("expires_at", new Date().toISOString()).in("campaign_id", ids).order("expires_at")
    ]);
    const balances: Record<string, number> = {};
    for (const x of (b.data ?? []) as { campaign_id: string; balance: number }[]) balances[x.campaign_id] = x.balance;
    return { campaigns, balances, vouchers: (v.data ?? []) as CampaignVoucher[] };
  }, [brandId, userId]);
  const [code, setCode] = useState<Code | null>(null);
  useEffect(() => {
    if (!data.data) return;
    const d0 = data.data;
    onMissing?.(promosMissing(d0.campaigns.map((c) => ({ goal: c.goal, balance: d0.balances[c.id] ?? 0 })), d0.vouchers.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.data]);
  const [used, setUsed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  // o caixa confirmou? (checa a cada 4 s enquanto o código está aberto)
  useEffect(() => {
    if (!code || used) return;
    const t = setInterval(async () => {
      const { data: row } = await supabase.from("campaign_vouchers").select("status").eq("id", code.id).maybeSingle();
      if (row?.status === "used") {
        setUsed(true);
        data.reload(true);
      }
    }, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code?.id, used]);

  const use = async (v: CampaignVoucher) => {
    setBusy(v.id);
    try {
      const r = await rpc<{ ok: boolean; error?: string; code?: string; code_expires_at?: string; reward_name?: string }>("use_campaign_voucher", { p_id: v.id });
      if (!r.ok) {
        data.reload(true);
        return toast.error(errorText(r.error ?? ""));
      }
      setUsed(false);
      setCode({ id: v.id, code: r.code!, code_expires_at: r.code_expires_at!, reward_name: r.reward_name! });
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(null);
    }
  };

  const d = data.data;
  if (!d || d.campaigns.length === 0) return null;

  return (
    <section aria-labelledby="camp-t">
      <BlockHeader id="camp-t" icon={<Stamp className="h-5 w-5 text-brand-500" />} title="Promoções com prêmio"
        text="Compras especiais valem selo extra. Completou a cartela, ganhou o prêmio na hora." />

      {d.vouchers.length > 0 && (
        <ul className="mb-3 space-y-2">
          {d.vouchers.map((v) => (
            <li key={v.id} className="flex items-center gap-3 rounded-2xl p-4 text-white" style={{ background: color }}>
              <Gift className="h-6 w-6 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">Você ganhou: {v.reward_name}</p>
                <p className="text-xs text-white/80">Vale até {fmtDay(v.expires_at)}</p>
              </div>
              <button type="button" onClick={() => use(v)} disabled={busy !== null}
                className="min-h-[40px] rounded-xl bg-white px-4 text-sm font-semibold text-ink-800 disabled:opacity-60">
                {busy === v.id ? "..." : "Usar"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <ul className="space-y-3">
        {d.campaigns.map((c) => {
          const bal = d.balances[c.id] ?? 0;
          const cond = campaignConditions(c);
          return (
            <li key={c.id} className="rounded-3xl bg-white p-5 ring-1 ring-ink-100">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold leading-tight">{c.name}</p>
                  <p className="text-sm text-ink-500">{c.rule_text}</p>
                  {cond && <p className="mt-0.5 text-xs text-ink-400">{cond}</p>}
                </div>
                <p className="shrink-0 font-display text-2xl font-extrabold" style={{ color }}>{bal}<span className="text-sm text-ink-400"> / {c.goal}</span></p>
              </div>
              <div className="mt-4"><StampGrid total={c.goal} filled={bal} color={color} size="sm" /></div>
              <p className="mt-3 text-sm font-semibold">
                {c.goal - bal === 1 ? "Falta 1 selo" : `Faltam ${c.goal - bal} selos`} para <span style={{ color }}>{c.reward_name}</span>
                {c.max_per_customer === 1 ? <span className="font-normal text-ink-400"> · uma vez por cliente</span> : null}
              </p>
              {c.reward_description && <p className="mt-1 text-xs text-ink-500">{c.reward_description}</p>}
            </li>
          );
        })}
      </ul>

      <Sheet open={!!code} onClose={() => setCode(null)} title="Usar vale">
        {code && (used ? (
          <div className="flex flex-col items-center py-6 text-center">
            <SuccessMark size={96} />
            <p className="mt-4 font-display text-2xl font-bold">Prêmio entregue!</p>
            <p className="text-ink-500">{code.reward_name}</p>
            <Button className="mt-6" onClick={() => setCode(null)}>Fechar</Button>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <p className="font-display text-xl font-bold">{code.reward_name}</p>
            <p className="text-sm text-ink-500">Mostre no caixa. O atendente lê o QR ou digita o código.</p>
            <div className="mt-4 rounded-3xl bg-white p-3 ring-4 ring-brand-100">
              <QRCodeSVG value={code.code} size={220} level="M" fgColor="#1F2A44" marginSize={1} />
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold tracking-[0.22em]">{code.code}</p>
            <Countdown className="mt-4" until={code.code_expires_at} total={15 * 60_000} />
            <p className="mt-3 text-xs text-ink-400">Se o tempo acabar, toque em "Usar" de novo: o vale continua seu até a validade.</p>
          </div>
        ))}
      </Sheet>
    </section>
  );
}
