import { Link } from "react-router-dom";
import { rpc } from "@/lib/supabase";
import { TierBadge } from "@/components/TierBadge";
import type { MyTier } from "@/lib/tiers";
import { motion } from "framer-motion";
import { Gift, ScanLine, Ticket } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { availableRewards, loadStores, nextReward } from "@/lib/customerData";
import { useLoad } from "@/lib/useLoad";
import { ago, faltam } from "@/lib/format";
import { EmptyState, Page, Skeleton, StoreAvatar } from "@/components/ui";
import { StampGrid } from "@/components/StampGrid";

export default function MyStamps() {
  const { user } = useAuth();
  const { data, loading } = useLoad(() => loadStores(user!.id), [user?.id]);
  const tiers = useLoad(() => rpc<MyTier[]>("my_tiers").catch(() => [] as MyTier[]), [user?.id]);
  const cards = (data ?? []).filter((s) => s.balance).sort((a, b) => (b.balance!.last_visit_at ?? "").localeCompare(a.balance!.last_visit_at ?? ""));
  const total = cards.reduce((a, s) => a + (s.balance?.balance ?? 0), 0);
  const ready = cards.reduce((a, s) => a + availableRewards(s.rewards, s.balance!.balance).length, 0);

  return (
    <Page className="px-5 pt-8 safe-t">
      <h1 className="text-[28px] font-bold">Meus selos</h1>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-brand-500 p-4 text-white">
          <p className="text-sm text-white/80">Selos acumulados</p>
          <p className="font-display text-3xl font-extrabold">{total}</p>
        </div>
        <div className="rounded-3xl bg-ink-800 p-4 text-white">
          <p className="text-sm text-white/70">Prêmios liberados</p>
          <p className="font-display text-3xl font-extrabold">{ready}</p>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {loading && !data ? (
          [0, 1].map((i) => <Skeleton key={i} className="h-60" />)
        ) : cards.length === 0 ? (
          <EmptyState
            icon={<Ticket />}
            title="Nenhum selo ainda"
            text="Depois de pagar, peça o QR de venda ao atendente e escaneie pelo botão do meio."
            action={<Link to="/app/escanear" className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-brand-500 px-5 font-semibold text-white"><ScanLine className="h-5 w-5" /> Escanear agora</Link>}
          />
        ) : (
          cards.map((s, i) => {
            const bal = s.balance!.balance;
            const need = s.program?.stamps_required ?? 10;
            const nx = nextReward(s.rewards, bal);
            const av = availableRewards(s.rewards, bal);
            return (
              <motion.div key={s.restaurant.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
                <Link to={`/app/loja/${s.restaurant.slug}`} className="block">
                  <div className="ticket-wrap">
                    <div className="ticket bg-white" style={{ ["--notch-y" as string]: "88px" }}>
                      <div className="flex h-[88px] items-center gap-3 px-5">
                        <StoreAvatar name={s.restaurant.name} color={s.restaurant.brand_color} size={52} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-lg font-bold">{s.restaurant.name}</p>
                          {(() => {
                            const t = tiers.data?.find((x) => x.restaurant_id === s.restaurant.id && x.enabled);
                            return t ? <TierBadge tier={t.tier} className="mt-1" /> : null;
                          })()}
                          <p className="text-sm text-ink-400">Última visita {ago(s.balance!.last_visit_at)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-display text-2xl font-extrabold" style={{ color: s.restaurant.brand_color }}>{bal}</p>
                          <p className="-mt-1 text-xs text-ink-400">de {need}</p>
                        </div>
                      </div>
                      <div className="mx-5 border-t-2 border-dashed border-ink-100" />
                      <div className="p-5">
                        <StampGrid total={need} filled={bal} color={s.restaurant.brand_color} size="sm" />
                        <p className="mt-4 text-sm font-semibold">
                          {av.length > 0 ? (
                            <span className="flex items-center gap-1.5 text-brand-600"><Gift className="h-4 w-4" /> {av.length === 1 ? `${av[0].name} liberado` : `${av.length} recompensas liberadas`}</span>
                          ) : nx ? (
                            <span className="text-ink-500">{bal} de {need} selos · {faltam(nx.stamps_cost - bal).toLowerCase()} para {nx.name}</span>
                          ) : (
                            <span className="text-ink-500">{bal} de {need} selos</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })
        )}
      </div>
    </Page>
  );
}
