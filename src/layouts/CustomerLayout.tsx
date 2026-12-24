import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { Badge, Compass, History, ScanLine, UserRound } from "lucide-react";
import { cn } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/auth/AuthProvider";
import { Spinner } from "@/components/ui";
import { Seal } from "@/components/Seal";
import { toast } from "sonner";
import { applyTheme } from "@/lib/theme";
import { ensurePushKey } from "@/lib/push";
import { CustomerIntro } from "@/components/CustomerIntro";

const items = [
  { to: "/app", label: "Descobrir", icon: Compass, end: true },
  { to: "/app/selos", label: "Meus selos", icon: Badge },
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
    <MotionConfig reducedMotion="user">
    <div className="app-cliente min-h-[100svh] bg-canvas text-fg">
      <CustomerIntro />
      <main className={cn("mx-auto w-full max-w-xl", fullBleed ? "" : "pb-28")}>
        <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
          <Outlet context={{ unread, setUnread }} />
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 shadow-[0_-8px_24px_-16px_rgba(31,42,68,.25)] backdrop-blur safe-b" aria-label="Menu principal">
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
                        whileTap={{ scale: 0.86, rotate: -14 }}
                        transition={{ type: "spring", stiffness: 500, damping: 16 }}
                        className="relative -mt-9 grid h-[72px] w-[72px] place-items-center text-surface"
                      >
                        <Seal className="h-[72px] w-[72px]"><Seal className="h-[62px] w-[62px]" color="#FF7A00"><it.icon className="h-7 w-7 text-navy" /></Seal></Seal>
                      </motion.span>
                      <span className={isActive ? "text-accent" : "text-muted"}>{it.label}</span>
                    </>
                  ) : (
                    <>
                      <span className="relative grid h-8 w-14 place-items-center">
                        {isActive && <motion.span layoutId="cnav" transition={{ type: "spring", stiffness: 480, damping: 34 }} className="absolute inset-0 rounded-full bg-brand-500/15" />}
                        <it.icon className="relative h-[22px] w-[22px]" strokeWidth={isActive ? 2.5 : 2} />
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
    </MotionConfig>
  );
}

export type CustomerOutlet = { unread: number; setUnread: (n: number | ((p: number) => number)) => void };
