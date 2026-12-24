import { toast } from "sonner";
import { Store } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import type { Unit } from "@/lib/units";
import { pinStore, setCounterSession } from "@/lib/counter";

/** Dono, gerente ou caixa com mais de uma loja escolhe em qual está trabalhando. */
export function UnitSwitcher({ className }: { className?: string }) {
  const { role, restaurant, refresh } = useAuth();
  const units = useLoad(() => rpc<Unit[]>("my_units"), [role, restaurant?.id]);
  // tablet do balcão com PIN fica preso à loja dele
  if ((units.data?.length ?? 0) < 2 || (role === "staff" && pinStore() === restaurant?.id)) return null;

  const change = async (id: string) => {
    const r = await rpc<{ ok: boolean }>("switch_unit", { p_id: id }).catch(() => ({ ok: false }));
    if (!r.ok) return toast.error("Não foi possível trocar de unidade.");
    setCounterSession(null);
    await refresh();
    toast.success("Unidade trocada.");
  };

  return (
    <label className={className}>
      <span className="sr-only">Unidade</span>
      <span className="relative flex items-center">
        <Store className="pointer-events-none absolute left-3 h-4 w-4 text-ink-400" aria-hidden />
        <select className="input min-h-[40px] bg-surface py-1.5 pl-9 text-sm" aria-label="Unidade" value={restaurant?.id ?? ""} onChange={(e) => change(e.target.value)}>
          {units.data!.map((u) => <option key={u.id} value={u.id}>{u.name}{u.is_primary ? " (principal)" : ""}</option>)}
        </select>
      </span>
    </label>
  );
}
