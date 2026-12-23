import { useState } from "react";
import { Pencil, Target } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { num } from "@/lib/format";
import { techError } from "@/lib/errors";
import { goalProgress } from "@/lib/goal";
import { Button } from "@/components/ui";

/** Meta de selos do mês, com barra de progresso e ritmo esperado para o dia de hoje. */
export function MonthlyGoal() {
  const { restaurant, refresh, role } = useAuth();
  const month = useLoad(() => rpc<number>("my_month_stamps"), [restaurant?.id]);
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  if (!restaurant || restaurant.monthly_stamp_goal === undefined) return null; // banco ainda sem a coluna
  const goal = restaurant.monthly_stamp_goal;
  const canEdit = role === "restaurant" || role === "manager";

  const save = async () => {
    const n = Math.round(Number(val));
    if (!n || n < 1) return toast.error("Informe uma meta de pelo menos 1 selo.");
    setBusy(true);
    const { error } = await supabase.from("restaurants").update({ monthly_stamp_goal: n }).eq("id", restaurant.id);
    setBusy(false);
    if (error) return toast.error(techError(error));
    await refresh();
    setEdit(false);
    toast.success("Meta do mês salva.");
  };

  const g = goal && month.data != null ? goalProgress(month.data, goal, new Date()) : null;

  return (
    <section className="card mb-6 p-5 sm:p-6" aria-labelledby="goal-t">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Target className="h-5 w-5 text-brand-500" /><h2 id="goal-t" className="text-lg font-bold">Meta do mês</h2></div>
        {canEdit && !edit && (
          <button onClick={() => { setVal(goal ? String(goal) : ""); setEdit(true); }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
            <Pencil className="h-4 w-4" /> {goal ? "Alterar" : "Definir meta"}
          </button>
        )}
      </div>
      {edit ? (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex-1">
            <span className="label">Selos para dar neste mês</span>
            <input className="input" type="number" min={1} inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value)} />
          </label>
          <Button onClick={save} loading={busy}>Salvar</Button>
          <Button variant="ghost" onClick={() => setEdit(false)}>Cancelar</Button>
        </div>
      ) : !goal ? (
        <p className="mt-2 text-sm text-muted">Defina quantos selos quer dar no mês e acompanhe o ritmo aqui.</p>
      ) : !g ? (
        <div className="mt-4 h-3 animate-pulse rounded-full bg-subtle" />
      ) : (
        <>
          <div className="mt-4 flex items-baseline justify-between">
            <p><span className="font-display text-3xl font-bold tabular-nums">{num(g.done)}</span> <span className="text-muted">de {num(goal)} selos</span></p>
            <span className="text-sm font-semibold">{g.pct}%</span>
          </div>
          <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuenow={g.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta">
            <div className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400" style={{ width: `${Math.min(100, g.pct)}%` }} />
            <span className="absolute inset-y-0 w-0.5 bg-fg/40" style={{ left: `${g.expectedPct}%` }} aria-hidden />
          </div>
          <p className="mt-2 text-sm text-muted">{g.message}</p>
        </>
      )}
    </section>
  );
}
