import { useEffect, useState } from "react";
import { ExternalLink, Star } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { cn } from "@/lib/format";
import { showGoogleInvite } from "@/lib/reviews";
import { Button } from "@/components/ui";

type Reviewable = { redemption_id: string; restaurant_id: string; restaurant_name: string; reward_name: string; confirmed_at: string };
type SubmitRes = { ok: true; google_review_url: string | null } | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  already_reviewed: "Você já avaliou este resgate.",
  expired: "O prazo para avaliar este resgate acabou (7 dias).",
  not_found: "Resgate não encontrado.",
  daily_limit: "Você já avaliou esta loja hoje. Tente de novo amanhã.",
  own_store: "Quem trabalha na loja não avalia a própria loja.",
  invalid_rating: "Escolha de 1 a 5 estrelas.",
  comment_too_long: "O comentário pode ter até 280 caracteres."
};

/**
 * "Como estava o seu Café grátis?" — 5 estrelas, comentário opcional e convite ao Google (nota 4 ou 5).
 * Avalia um resgate confirmado. Com `verify`, só aparece se o resgate ainda puder ser avaliado.
 */
export function ReviewPrompt({ redemptionId, rewardName, verify = false, onDone, onSkip, tone = "light" }: {
  redemptionId: string;
  rewardName: string;
  verify?: boolean;
  onDone?: () => void;
  onSkip?: () => void;
  tone?: "light" | "card";
}) {
  const [allowed, setAllowed] = useState(!verify);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ google: string | null } | null>(null);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    if (!verify) return;
    let alive = true;
    rpc<Reviewable[]>("my_reviewable_redemptions").then((list) => {
      if (alive && Array.isArray(list)) setAllowed(list.some((v) => v.redemption_id === redemptionId));
    }, () => undefined);
    return () => { alive = false; };
  }, [verify, redemptionId]);

  if (!allowed || skipped) return null;

  const send = async () => {
    if (!rating) return toast.error("Escolha de 1 a 5 estrelas.");
    setBusy(true);
    try {
      const r = await rpc<SubmitRes>("submit_review", { p_redemption_id: redemptionId, p_rating: rating, p_comment: comment.trim() || null, p_anonymous: anonymous });
      if (!r.ok) return toast.error(ERRORS[r.error] ?? "Não foi possível enviar a avaliação.");
      setDone({ google: r.google_review_url });
      onDone?.();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  const box = cn("rounded-2xl p-4", tone === "card" ? "bg-subtle" : "bg-brand-500/10");

  if (done) {
    return (
      <div className={box} role="status">
        <p className="text-center font-semibold">Obrigado pela avaliação!</p>
        {showGoogleInvite(rating, done.google) && (
          <a href={done.google!} target="_blank" rel="noopener noreferrer"
            className="mt-3 flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-surface font-semibold text-accent shadow-sm">
            Avaliar também no Google <ExternalLink className="h-4 w-4" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={box}>
      <p className="text-center font-semibold">Como estava o seu {rewardName}?</p>
      <div className="mt-2 flex justify-center gap-1" role="radiogroup" aria-label="Nota da recompensa">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
            onClick={() => setRating(n)} className="grid h-11 w-11 place-items-center rounded-xl">
            <Star className={cn("h-8 w-8 transition", n <= rating ? "text-amber-400" : "text-muted/50")} fill={n <= rating ? "currentColor" : "none"} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="mt-3 space-y-3">
          <textarea className="input min-h-[72px] text-sm" maxLength={280} placeholder="Quer contar mais? (opcional)" aria-label="Comentário"
            value={comment} onChange={(e) => setComment(e.target.value)} />
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" className="h-4 w-4 accent-brand-500" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            Enviar sem meu nome
          </label>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="ghost" className="flex-1" onClick={() => { setSkipped(true); onSkip?.(); }}>Agora não</Button>
        <Button type="button" className="flex-1" loading={busy} disabled={!rating} onClick={send}>Enviar</Button>
      </div>
    </div>
  );
}
