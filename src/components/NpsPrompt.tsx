import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { cn } from "@/lib/format";
import { npsFollowUp } from "@/lib/insights";
import { Button } from "@/components/ui";

type Pending = { restaurant_id: string; name: string; logo_url: string | null; visited_at: string };

/** "De 0 a 10, quanto você recomendaria a loja?" — aparece depois de uma visita, no máximo 1 vez a cada 60 dias. */
export function NpsPrompt() {
  const [store, setStore] = useState<Pending | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    rpc<Pending[]>("my_pending_nps").then((l) => { if (alive && Array.isArray(l) && l[0]) setStore(l[0]); }, () => undefined);
    return () => { alive = false; };
  }, []);

  if (!store) return null;

  const send = async (s: number | null) => {
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string }>("submit_nps", { p_restaurant_id: store.restaurant_id, p_score: s, p_comment: s === null ? null : comment.trim() || null });
      if (!r.ok && r.error !== "already_answered") return toast.error("Não foi possível enviar agora.");
      if (s === null) setStore(null); else setDone(true);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return <div role="status" className="mt-5 rounded-2xl bg-brand-500/10 p-4 text-center font-semibold">Obrigado! Sua resposta ajuda {store.name} a melhorar.</div>;
  }

  return (
    <section aria-label="Avalie sua visita" className="relative mt-5 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <button type="button" onClick={() => send(null)} disabled={busy} aria-label="Agora não"
        className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-subtle"><X className="h-4 w-4" /></button>
      <p className="pr-8 font-semibold">De 0 a 10, quanto você recomendaria {store.name} a um amigo?</p>
      <div className="mt-3 grid grid-cols-11 gap-1" role="radiogroup" aria-label="Nota de 0 a 10">
        {Array.from({ length: 11 }, (_, i) => (
          <button key={i} type="button" role="radio" aria-checked={score === i} onClick={() => setScore(i)}
            className={cn("min-h-[40px] rounded-lg text-sm font-bold ring-1 ring-line",
              score === i ? (i >= 9 ? "bg-emerald-500 text-white" : i >= 7 ? "bg-amber-400 text-navy" : "bg-red-500 text-white") : "bg-subtle")}>
            {i}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted"><span>Nada provável</span><span>Muito provável</span></div>
      {score !== null && (
        <>
          <label htmlFor="nps-c" className="mt-3 block text-sm font-semibold">{npsFollowUp(score)} <span className="font-normal text-muted">(opcional)</span></label>
          <textarea id="nps-c" className="input mt-1 min-h-[72px]" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
          <Button className="mt-3 w-full" loading={busy} onClick={() => send(score)}>Enviar</Button>
        </>
      )}
    </section>
  );
}
