import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Store, Ticket } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { homeForRole } from "@/lib/access";
import { roleAt } from "@/lib/door";
import { pinStore } from "@/lib/counter";
import { cn } from "@/lib/format";

/** Menu do painel: gerente ou caixa abre os próprios selos com o mesmo e-mail. Some no tablet do balcão com PIN. */
export function MyStampsLink({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  const { role, roles, restaurant, refresh } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  if ((role !== "staff" && role !== "manager") || pinStore() === restaurant?.id) return null;

  const open = async () => {
    setBusy(true);
    try {
      if (!roles.includes("customer")) {
        const r = await rpc<{ ok: boolean }>("use_as_customer");
        if (!r.ok) throw new Error("Não foi possível abrir seus selos.");
        await refresh();
      }
      nav("/app"); // a proteção de rotas troca de área
    } catch (e) {
      toast.error(techError(e));
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={open} disabled={busy} aria-label="Meus selos" title="Meus selos como cliente"
      className={cn("flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium text-ink-300 hover:bg-white/5 hover:text-white disabled:opacity-60", collapsed && "justify-center px-0", className)}>
      <Ticket className="h-[18px] w-[18px] shrink-0" /> {!collapsed && "Meus selos"}
    </button>
  );
}

/** Perfil do cliente que também é da equipe: volta ao painel. */
export function StorePanelLink() {
  const { roles } = useAuth();
  const store = roleAt(roles ?? [], "restaurant");
  if (!store) return null;
  return (
    <Link to={homeForRole(store)} className="card mt-4 flex min-h-[56px] items-center gap-3 px-5 font-medium">
      <Store className="h-5 w-5 text-brand-500" /> <span className="flex-1">Painel da loja</span><ChevronRight className="h-5 w-5 text-muted/70" />
    </Link>
  );
}
