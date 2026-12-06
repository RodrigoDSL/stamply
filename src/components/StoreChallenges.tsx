import { Flag } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { endsText, progressPct, type StoreChallenge } from "@/lib/challenges";

/** Cliente: desafios ativos da loja com barra de progresso. */
export function StoreChallenges({ restaurantId }: { restaurantId: string }) {
  const { data } = useLoad(() => rpc<StoreChallenge[]>("store_challenges", { p_restaurant_id: restaurantId }).catch(() => []), [restaurantId]);
  if (!data?.length) return null;
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Flag className="h-5 w-5 text-brand-500" /> Desafios</h2>
      <ul className="space-y-3">
        {data.map((c) => (
          <li key={c.id} className="card p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{c.title}</p>
              <span className="shrink-0 text-xs text-ink-400">{endsText(c.ends_at)}</span>
            </div>
            <p className="text-sm text-ink-500">{c.visits_needed} visitas valem +{c.bonus_stamps} selos</p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-label={`Progresso: ${c.progress} de ${c.visits_needed} visitas`}
              aria-valuemin={0} aria-valuemax={c.visits_needed} aria-valuenow={c.progress}>
              <div className="h-full rounded-full bg-brand-500" style={{ width: `${progressPct(c.progress, c.visits_needed)}%` }} />
            </div>
            <p className="mt-1.5 text-xs font-medium text-ink-600">
              {c.completed ? "Desafio completo! Bônus entregue." : `${c.progress} de ${c.visits_needed} visitas`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
