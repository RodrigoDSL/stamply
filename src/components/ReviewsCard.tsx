import { Star } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/format";
import { reviewStats, type ReviewRow } from "@/lib/reviews";
import { Skeleton } from "@/components/ui";

/** Início do painel: média dos últimos 30 dias, variação, barras de 1 a 5 e comentários recentes. */
export function ReviewsCard({ restaurantId }: { restaurantId: string }) {
  const { data, loading } = useLoad(async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 60 * 86_400_000);
    const rows = await rpc<ReviewRow[]>("restaurant_reviews", { p_from: from.toISOString(), p_to: new Date(now.getTime() + 60_000).toISOString() });
    return reviewStats(rows ?? [], now);
  }, [restaurantId]);

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-lg font-bold">Avaliações · 30 dias</h2>
      {loading && !data ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : !data || data.count === 0 ? (
        <p className="mt-3 text-sm text-ink-400">Ainda sem avaliações. Depois de ganhar o selo, o cliente pode dar de 1 a 5 estrelas.</p>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-3">
            <p className="font-display text-4xl font-extrabold tabular-nums">{data.avg!.toFixed(1).replace(".", ",")}</p>
            <Star className="mb-2 h-6 w-6 text-amber-400" fill="currentColor" />
            <p className="mb-1.5 text-sm text-ink-400">
              {data.count} {data.count === 1 ? "avaliação" : "avaliações"}
              {data.delta !== null && data.delta !== 0 && (
                <span className={cn("ml-2 font-semibold", data.delta > 0 ? "text-emerald-600" : "text-red-600")}>
                  {data.delta > 0 ? "▲" : "▼"} {Math.abs(data.delta).toFixed(1).replace(".", ",")} vs. 30 dias antes
                </span>
              )}
            </p>
          </div>
          <ul className="mt-4 space-y-1.5" aria-label="Distribuição das notas">
            {[5, 4, 3, 2, 1].map((n) => {
              const c = data.dist[n - 1];
              return (
                <li key={n} className="flex items-center gap-2 text-sm">
                  <span className="w-4 tabular-nums text-ink-500">{n}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${(c / data.count) * 100}%` }} />
                  </div>
                  <span className="w-6 text-right tabular-nums text-ink-400">{c}</span>
                </li>
              );
            })}
          </ul>
          {data.recent.length > 0 && (
            <ul className="mt-5 divide-y divide-ink-100">
              {data.recent.map((r) => (
                <li key={r.id} className="py-3">
                  <p className="text-sm"><span className="text-amber-500">{"★".repeat(r.rating)}</span><span className="text-ink-200">{"★".repeat(5 - r.rating)}</span></p>
                  <p className="mt-1 text-sm">{r.comment}</p>
                  <p className="mt-1 text-xs text-ink-400">{r.customer_name ?? "Anônimo"} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: ptBR })}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
