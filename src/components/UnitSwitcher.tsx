import { toast } from "sonner";
import { Store } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import type { Unit } from "@/lib/units";

/** Dono com mais de uma unidade escolhe em qual está trabalhando. */
export function UnitSwitcher({ className }: { className?: string }) {
  const { role, restaurant, refresh } = useAuth();
  const units = useLoad(() => (role === "restaurant" ? rpc<Unit[]>("my_units") : Promise.resolve([] as Unit[])), [role, restaurant?.id]);
  if (role !== "restaurant" || (units.data?.length ?? 0) < 2) return null;

  const change = async (id: string) => {
    const r = await rpc<{ ok: boolean }>("switch_unit", { p_id: id }).catch(() => ({ ok: false }));
    if (!r.ok) return toast.error("Não foi possível trocar de unidade.");
    await refresh();
    toast.success("Unidade trocada.");
  };

  return (
    <label className={className}>
      <span className="sr-only">Unidade</span>
      <span className="relative flex items-center">
        <Store className="pointer-events-none absolute left-3 h-4 w-4 text-ink-400" aria-hidden />
        <select className="input min-h-[40px] py-1.5 pl-9 text-sm" aria-label="Unidade" value={restaurant?.id ?? ""} onChange={(e) => change(e.target.value)}>
          {units.data!.map((u) => <option key={u.id} value={u.id}>{u.name}{u.is_primary ? " (principal)" : ""}</option>)}
        </select>
      </span>
    </label>
  );
}
