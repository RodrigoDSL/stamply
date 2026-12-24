import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { num } from "@/lib/format";
import { addDays, storeMidnight } from "@/lib/storeTime";
import type { UnitSummary } from "@/lib/units";

/** Relatório "Todas as unidades": uma linha por unidade e o total (só o dono, com 2+ unidades). */
export function UnitsReport({ from, to, tz }: { from: string; to: string; tz: string }) {
  const { role } = useAuth();
  const p_from = storeMidnight(from, tz).toISOString();
  const p_to = storeMidnight(addDays(to, 1), tz).toISOString();
  const { data } = useLoad(
    () => (role === "restaurant" ? rpc<UnitSummary[]>("units_summary", { p_from, p_to }).catch(() => []) : Promise.resolve([])),
    [role, from, to, tz]
  );
  if (!data || data.length < 2) return null;
  const total = data.reduce((t, u) => ({ visits: t.visits + u.visits, stamps: t.stamps + u.stamps, redemptions: t.redemptions + u.redemptions, new_customers: t.new_customers + u.new_customers }),
    { visits: 0, stamps: 0, redemptions: 0, new_customers: 0 });
  return (
    <section className="card overflow-x-auto p-5 sm:p-6">
      <h3 className="mb-3 text-lg font-bold">Todas as unidades</h3>
      <table className="w-full min-w-[520px] text-sm">
        <thead className="text-left text-ink-400">
          <tr><th className="py-2 font-semibold">Unidade</th><th className="py-2 text-right font-semibold">Visitas</th><th className="py-2 text-right font-semibold">Selos</th>
            <th className="py-2 text-right font-semibold">Resgates</th><th className="py-2 text-right font-semibold">Clientes novos</th></tr>
        </thead>
        <tbody>
          {data.map((u) => (
            <tr key={u.id} className="border-t border-dashed border-ink-100">
              <td className="py-2 font-medium">{u.name}</td><td className="py-2 text-right tabular-nums">{num(u.visits)}</td><td className="py-2 text-right tabular-nums">{num(u.stamps)}</td>
              <td className="py-2 text-right tabular-nums">{num(u.redemptions)}</td><td className="py-2 text-right tabular-nums">{num(u.new_customers)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-ink-200 font-bold">
            <td className="py-2">Total</td><td className="py-2 text-right tabular-nums">{num(total.visits)}</td><td className="py-2 text-right tabular-nums">{num(total.stamps)}</td>
            <td className="py-2 text-right tabular-nums">{num(total.redemptions)}</td><td className="py-2 text-right tabular-nums">{num(total.new_customers)}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
