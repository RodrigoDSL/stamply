import { useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/format";
import { techError } from "@/lib/errors";
import { canEditReply, reviewStats, type ReviewRow } from "@/lib/reviews";
import { Button, Skeleton } from "@/components/ui";

const REPLY_ERRORS: Record<string, string> = {
  locked: "A resposta só pode ser editada nas primeiras 24 horas.",
  invalid_reply: "Escreva a resposta (até 280 caracteres).",
  not_found: "Avaliação não encontrada."
};

/** Resposta da loja: uma por avaliação, editável por 24 h. */
function Reply({ review, onSaved }: { review: ReviewRow; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(review.reply ?? "");
  const [busy, setBusy] = useState(false);
  const editable = canEditReply(review.reply_at);

  const save = async () => {
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string }>("reply_review", { p_review_id: review.id, p_reply: text });
      if (!r.ok) return toast.error(REPLY_ERRORS[r.error ?? ""] ?? "Não foi possível responder.");
      toast.success(review.reply ? "Resposta atualizada." : "Resposta enviada. O cliente recebe um aviso no app.");
      setOpen(false);
      onSaved();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  if (open) {
    return (
      <div className="mt-2 space-y-2">
        <textarea className="input min-h-[64px] text-sm" maxLength={280} value={text} onChange={(e) => setText(e.target.value)}
          aria-label="Resposta da loja" placeholder="Agradeça ou explique o que vai melhorar" />
        <div className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="button" size="sm" loading={busy} disabled={!text.trim()} onClick={save}>{review.reply ? "Salvar" : "Responder"}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-2">
      {review.reply && <p className="rounded-xl bg-ink-50 px-3 py-2 text-sm text-ink-600"><b>Sua resposta:</b> {review.reply}</p>}
      {editable && (
        <button type="button" className="mt-1 text-sm font-semibold text-brand-600" onClick={() => setOpen(true)}>
          {review.reply ? "Editar resposta" : "Responder"}
        </button>
      )}
    </div>
  );
}

/** Início do painel: notas dos resgates nos últimos 30 dias, por recompensa, e comentários com resposta. */
export function ReviewsCard({ restaurantId }: { restaurantId: string }) {
  const { data, loading, reload } = useLoad(async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 60 * 86_400_000);
    const rows = await rpc<ReviewRow[]>("restaurant_reviews", { p_from: from.toISOString(), p_to: new Date(now.getTime() + 60_000).toISOString() });
    return reviewStats(rows ?? [], now);
  }, [restaurantId]);

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="reviews-title">
      <h2 id="reviews-title" className="text-lg font-bold">Avaliações dos resgates · 30 dias</h2>
      {loading && !data ? (
        <Skeleton className="mt-4 h-24 w-full" />
      ) : !data || data.count === 0 ? (
        <p className="mt-3 text-sm text-ink-400">Ainda sem avaliações. Depois que o resgate é confirmado, o cliente pode dar de 1 a 5 estrelas para a recompensa.</p>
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
          {data.byReward.length > 0 && (
            <ul className="mt-5 space-y-1 text-sm" aria-label="Nota por recompensa">
              {data.byReward.map((b) => (
                <li key={b.name} className="flex items-center justify-between gap-3">
                  <span className="truncate">{b.name}</span>
                  <span className="shrink-0 tabular-nums text-ink-500"><b className="text-ink-800">{b.avg.toFixed(1).replace(".", ",")}</b> ★ · {b.count}</span>
                </li>
              ))}
            </ul>
          )}
          {data.recent.length > 0 && (
            <ul className="mt-5 divide-y divide-ink-100">
              {data.recent.map((r) => (
                <li key={r.id} className="py-3">
                  <p className="text-sm"><span className="text-amber-500">{"★".repeat(r.rating)}</span><span className="text-ink-200">{"★".repeat(5 - r.rating)}</span></p>
                  <p className="mt-1 text-sm">{r.comment}</p>
                  <p className="mt-1 text-xs text-ink-400">{r.customer_name ?? "Anônimo"} · {r.reward_name ?? "Recompensa"} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true, locale: ptBR })}</p>
                  <Reply review={r} onSaved={() => reload(true)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
