import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { Badge, Bell, Compass, History, ScanLine, UserRound } from "lucide-react";
import { cn } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/auth/AuthProvider";
import { Spinner } from "@/components/ui";
import { Seal } from "@/components/Seal";
import { Logo } from "@/components/Logo";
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
  // vitrine e cartões aproveitam a tela larga; formulários e leitura ficam em coluna
  const wide = pathname === "/app" || pathname === "/app/" || pathname.startsWith("/app/selos");
  const store = pathname.startsWith("/app/loja");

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
      <header className="sticky top-0 z-40 hidden border-b border-line bg-surface/95 backdrop-blur lg:block">
        <nav className="mx-auto flex h-[68px] max-w-6xl items-center gap-1 px-5" aria-label="Menu do topo">
          <Link to="/app" aria-label="Stamply, início" className="mr-6"><Logo /></Link>
          {items.filter((it) => !it.center).map((it) => (
            <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cn("relative flex h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors", isActive ? "text-accent" : "text-muted hover:text-fg")}>
              {({ isActive }) => (<>{isActive && <motion.span layoutId="cnav-top" transition={{ type: "spring", stiffness: 480, damping: 34 }} className="absolute inset-0 rounded-full bg-brand-500/15" />}<span className="relative">{it.label}</span></>)}
            </NavLink>
          ))}
          <Link to="/app/avisos" aria-label={`Avisos${unread ? `, ${unread} novos` : ""}`} className="relative ml-auto grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-subtle">
            <Bell className="h-5 w-5" />
            {unread > 0 && <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-navy">{unread > 9 ? "9+" : unread}</span>}
          </Link>
          <Link to="/app/escanear" className="ml-2 flex h-11 items-center gap-2 rounded-full bg-brand-500 px-5 text-sm font-bold text-navy hover:bg-brand-400"><ScanLine className="h-5 w-5" /> Escanear</Link>
        </nav>
      </header>
      <main className={cn("mx-auto w-full max-w-xl", wide && "md:max-w-3xl lg:max-w-6xl", store && "md:max-w-3xl", fullBleed ? "" : "pb-28 lg:pb-12")}>
        <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
          <Outlet context={{ unread, setUnread }} />
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 shadow-[0_-8px_24px_-16px_rgba(31,42,68,.25)] backdrop-blur safe-b lg:hidden" aria-label="Menu principal">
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
