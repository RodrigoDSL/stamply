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
import { ensurePushKey } from "@/lib/push";
import { CustomerIntro } from "@/components/CustomerIntro";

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
    ensurePushKey(); // já deixa pronto o convite de avisos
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
      <CustomerIntro />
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
                    isActive ? "text-accent" : "text-muted"
                  )
                }
              >
                {({ isActive }) =>
                  it.center ? (
                    <>
                      <motion.span
                        whileTap={{ scale: 0.92 }}
                        className="-mt-8 grid h-[62px] w-[62px] place-items-center rounded-full bg-brand-500 text-navy shadow-glow ring-[5px] ring-surface"
                      >
                        <it.icon className="h-7 w-7" />
                      </motion.span>
                      <span className={isActive ? "text-accent" : "text-muted"}>{it.label}</span>
                    </>
                  ) : (
                    <>
                      <span className="relative grid h-9 w-9 place-items-center">
                        <it.icon className="relative h-[22px] w-[22px]" strokeWidth={isActive ? 2.5 : 2} />
                        {isActive && <motion.span layoutId="cnav" className="absolute -top-2 h-[3px] w-6 rounded-full bg-brand-500" />}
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
