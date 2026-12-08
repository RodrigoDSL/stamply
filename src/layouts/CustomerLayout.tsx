import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Compass, History, ScanLine, Ticket, UserRound } from "lucide-react";
import { cn } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/auth/AuthProvider";
import { Spinner } from "@/components/ui";
import { toast } from "sonner";
import { applyTheme } from "@/lib/theme";

const items = [
  { to: "/app", label: "Descobrir", icon: Compass, end: true },
  { to: "/app/selos", label: "Meus selos", icon: Ticket },
  { to: "/app/escanear", label: "Escanear", icon: ScanLine, center: true },
  { to: "/app/historico", label: "Histórico", icon: History },
  { to: "/app/perfil", label: "Perfil", icon: UserRound }
];

export function CustomerLayout() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  const fullBleed = pathname.startsWith("/app/escanear");

  // tema só na área do cliente; "Seguir o celular" acompanha a troca do aparelho
  useEffect(() => {
    applyTheme(true);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => applyTheme(true);
    mq.addEventListener?.("change", on);
    return () => { mq.removeEventListener?.("change", on); applyTheme(false); };
  }, []);

  // selos chegando de qualquer loja aparecem como aviso, mesmo fora da tela de escanear
  useEffect(() => {
    if (!user) return;
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", user.id)
      .is("read_at", null)
      .then(({ count }) => setUnread(count ?? 0));

    const ch = supabase
      .channel("customer-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `customer_id=eq.${user.id}` }, (p) => {
        setUnread((n) => n + 1);
        const row = p.new as { title: string; body: string };
        toast(row.title, { description: row.body, action: { label: "Ver", onClick: () => nav("/app/avisos") } });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, nav]);

  return (
    <div className="min-h-[100svh] bg-canvas text-fg">
      <main className={cn("mx-auto w-full max-w-xl", fullBleed ? "" : "pb-28")}>
        <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
          <Outlet context={{ unread, setUnread }} />
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur safe-b" aria-label="Menu principal">
        <ul className="mx-auto grid max-w-xl grid-cols-5 items-end px-2 pt-2">
          {items.map((it) => (
            <li key={it.to} className="flex justify-center">
              <NavLink
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  cn(
                    "relative flex min-h-[52px] w-full flex-col items-center justify-end gap-1 text-[11px] font-semibold",
                    isActive ? "text-fg" : "text-muted"
                  )
                }
              >
                {({ isActive }) =>
                  it.center ? (
                    <>
                      <motion.span
                        whileTap={{ scale: 0.92 }}
                        className="-mt-9 grid h-[66px] w-[66px] place-items-center rounded-full bg-head text-white shadow-[0_12px_28px_-10px_rgba(31,42,68,.7)] ring-[6px] ring-canvas outline outline-2 outline-offset-[-2px] outline-brand-500"
                      >
                        <it.icon className="h-7 w-7" />
                      </motion.span>
                      <span className={isActive ? "text-fg" : "text-muted"}>{it.label}</span>
                    </>
                  ) : (
                    <>
                      <span className="relative grid h-9 w-9 place-items-center">
                        {isActive && <motion.span layoutId="cnav" className="absolute inset-0 rounded-full bg-brand-500" />}
                        <it.icon className={cn("relative h-5 w-5", isActive && "text-navy")} />
                      </span>
                      {it.label}
                    </>
                  )
                }
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export type CustomerOutlet = { unread: number; setUnread: (n: number | ((p: number) => number)) => void };
