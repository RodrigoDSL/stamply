import { Award, Lock } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { achievements, type Move } from "@/lib/achievements";
import { Skeleton } from "@/components/ui";
import { Seal } from "@/components/Seal";

/** Quadro de conquistas no Perfil. */
export function Achievements({ userId }: { userId: string }) {
  const { data } = useLoad(async () => {
    const { data, error } = await supabase.from("stamp_movements").select("kind, delta, restaurant_id, created_at")
      .eq("customer_id", userId).order("created_at", { ascending: false }).limit(1000);
    if (error) throw error;
    return achievements((data ?? []) as Move[]);
  }, [userId]);
  const done = data?.filter((a) => a.done).length ?? 0;

  return (
    <section className="card mt-6 p-5" aria-labelledby="ach-t">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2"><Award className="h-5 w-5 text-brand-500" /><h2 id="ach-t" className="text-lg font-bold">Conquistas</h2></div>
        {data && <span className="text-sm font-semibold text-muted">{done} de {data.length}</span>}
      </div>
      {!data ? (
        <Skeleton className="mt-4 h-40" />
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {data.map((a) => (
            <li key={a.id} className={`rounded-2xl p-3 ring-1 ${a.done ? "bg-brand-500/10 ring-brand-500/30" : "bg-subtle/60 ring-line"}`}>
              <div>
                <Seal size={38} className={a.done ? "text-brand-500" : "text-muted/25"}>
                  {a.done ? <Award className="h-[18px] w-[18px] text-navy" /> : <Lock className="h-3.5 w-3.5 text-muted" />}
                </Seal>
                <p className="mt-2 text-sm font-bold leading-tight">{a.title}</p>
              </div>
              <p className="mt-1 text-xs text-muted">{a.text}</p>
              {!a.done && a.goal > 1 && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-label={`${a.progress} de ${a.goal}`}>
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(a.progress / a.goal) * 100}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
