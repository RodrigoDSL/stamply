import { ArrowLeft, Clock, Gift, Info, Package, ScrollText } from "lucide-react";
import { Button, Sheet } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { Progress } from "@/components/StampGrid";
import { plural } from "@/lib/format";
import { blockText, rewardStatus } from "@/lib/rewardStatus";
import type { Reward } from "@/lib/types";

type Lim = { left_today: number | null; my_left_today: number | null } | undefined;

/** Painel de detalhes da recompensa (sobe de baixo no celular, janela no computador). */
export function RewardDetails({ reward, balance, limit, color, rules, onClose, onRedeem }: {
  reward: Reward | null;
  balance: number;
  limit: Lim;
  color: string;
  rules: string | null | undefined;
  onClose: () => void;
  onRedeem: (r: Reward) => void;
}) {
  const st = reward ? rewardStatus(reward, balance, limit) : null;
  return (
    <Sheet open={!!reward} onClose={onClose} title="Detalhes da recompensa">
      {reward && st && (
        <div className="space-y-5">
          <div className="overflow-hidden rounded-3xl">
            <div className="aspect-[16/10]">
              <Photo src={reward.image_url} alt={reward.name} color={color} className="h-full w-full object-cover" fallback={<Gift className="h-12 w-12" />} />
            </div>
          </div>

          <div>
            <h3 className="font-display text-2xl font-bold leading-tight">{reward.name}</h3>
            <p className="mt-1 text-ink-500">{plural(reward.stamps_cost, "selo", "selos")}</p>
          </div>

          <div className="rounded-2xl bg-ink-50 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">Você tem {plural(balance, "selo", "selos")}</p>
              <p className="text-sm font-bold" style={{ color }}>{st.missing > 0 ? blockText("missing", st.missing) : "Já dá para resgatar"}</p>
            </div>
            <Progress className="mt-2" value={Math.min(balance, reward.stamps_cost)} max={reward.stamps_cost} color={color} />
          </div>

          {reward.description && (
            <section aria-label="Descrição">
              <p className="whitespace-pre-line text-ink-700">{reward.description}</p>
            </section>
          )}

          {(reward.stock !== null || reward.daily_limit != null || reward.customer_daily_limit != null) && (
            <section className="space-y-2 text-sm" aria-label="Disponibilidade">
              <h4 className="flex items-center gap-2 font-bold"><Package className="h-4 w-4 text-brand-500" /> Disponibilidade</h4>
              {reward.stock !== null && <p>{reward.stock > 0 ? `Restam ${plural(reward.stock, "unidade", "unidades")}` : "Esgotada"}</p>}
              {reward.daily_limit != null && (
                <p>Até {reward.daily_limit} por dia na loja{limit?.left_today != null ? ` · ${limit.left_today === 0 ? "acabou hoje" : `restam ${limit.left_today} hoje`}` : ""}</p>
              )}
              {reward.customer_daily_limit != null && (
                <p>{reward.customer_daily_limit === 1 ? "1 por cliente por dia" : `Até ${reward.customer_daily_limit} por cliente por dia`}</p>
              )}
            </section>
          )}

          {rules && (
            <section className="space-y-1 text-sm" aria-label="Regras do programa">
              <h4 className="flex items-center gap-2 font-bold"><ScrollText className="h-4 w-4 text-brand-500" /> Regras do programa</h4>
              <p className="whitespace-pre-line text-ink-600">{rules}</p>
            </section>
          )}

          <section className="flex gap-3 rounded-2xl bg-brand-50 p-4 text-sm text-ink-700" aria-label="Como funciona o resgate">
            <Clock className="h-5 w-5 shrink-0 text-brand-500" />
            <p>Ao resgatar, você recebe um código que vale <b>15 minutos</b> para mostrar no caixa. Os selos só saem do seu cartão quando o atendente confirmar.</p>
          </section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Button variant="outline" className="sm:flex-1" icon={<ArrowLeft className="h-5 w-5" />} onClick={onClose}>Voltar</Button>
            {st.ok ? (
              <Button className="sm:flex-1" onClick={() => onRedeem(reward)}>Resgatar</Button>
            ) : (
              <p className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-ink-100 px-4 text-sm font-semibold text-ink-500 sm:flex-1">
                <Info className="h-4 w-4" /> {blockText(st.block, st.missing)}
              </p>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
