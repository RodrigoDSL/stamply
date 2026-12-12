import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3, ChevronsLeft, ChevronsRight, Gift, LogOut, Megaphone, Menu, ReceiptText, ScanLine, Settings, Users, UtensilsCrossed, X, Zap,
  Printer,
  FileBarChart,
  CreditCard
} from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/format";
import { canOpen } from "@/lib/access";
import { Spinner, StoreAvatar } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { BillingBanner } from "@/components/BillingBanner";
import { UnitSwitcher } from "@/components/UnitSwitcher";

const items = [
  { to: "/restaurant", label: "Início", icon: BarChart3, end: true },
  { to: "/restaurant/qr-venda", label: "QR de venda", icon: Zap },
  { to: "/restaurant/validar", label: "Validar resgate", icon: ScanLine },
  { to: "/restaurant/resgates", label: "Resgates", icon: ReceiptText },
  { to: "/restaurant/clientes", label: "Clientes", icon: Users },
  { to: "/restaurant/recompensas", label: "Recompensas", icon: Gift },
  { to: "/restaurant/cardapio", label: "Cardápio", icon: UtensilsCrossed },
  { to: "/restaurant/campanhas", label: "Campanhas", icon: Megaphone },
  { to: "/restaurant/relatorios", label: "Relatórios", icon: FileBarChart },
  { to: "/restaurant/kit", label: "Kit de divulgação", icon: Printer },
  { to: "/restaurant/plano", label: "Plano", icon: CreditCard },
  { to: "/restaurant/configuracoes", label: "Configurações", icon: Settings }
];

function NavItems({ collapsed, onNavigate, animated = true }: { collapsed?: boolean; onNavigate?: () => void; animated?: boolean }) {
  const { role } = useAuth();
  // funcionário vê só as telas do caixa
  const visible = items.filter((it) => canOpen(role, it.to));
  return (
    <ul className="space-y-1.5">
      {visible.map((it) => (
        <li key={it.to}>
          <NavLink
            to={it.to}
            end={it.end}
            onClick={onNavigate}
            title={collapsed ? it.label : undefined}
            className={({ isActive }) =>
              cn(
                "relative flex min-h-[50px] items-center gap-3.5 rounded-2xl px-4 font-medium transition-colors",
                isActive ? "text-white" : "text-ink-500 hover:bg-ink-50 hover:text-ink-800",
                collapsed && "justify-center px-0"
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && !animated && <span className="absolute inset-0 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-400 shadow-glow" />}
                {/* layoutId só na lateral do desktop: no menu do celular, o destaque animado surgindo no item novo
                    enquanto o menu sai impedia o AnimatePresence de remover a camada (fixed inset-0), que bloqueava os toques */}
                {isActive && animated && (
                  <motion.span layoutId="rnav" className="absolute inset-0 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-400 shadow-glow" transition={{ type: "spring", stiffness: 400, damping: 34 }} />
                )}
                <it.icon className="relative h-5 w-5 shrink-0" />
                {!collapsed && <span className="relative">{it.label}</span>}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function RestaurantLayout() {
  const { restaurant, signOut, role } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = useNavigate();
  // fecha o menu em qualquer troca de rota, inclusive pelo voltar do celular
  useEffect(() => setOpen(false), [pathname]);
  const current = items.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));

  const out = async () => {
    await signOut();
    nav("/restaurant/login", { replace: true });
  };

  return (
    <div className="min-h-[100svh] bg-ink-50 lg:flex">
      {/* lateral (desktop) */}
      <aside className={cn("sticky top-0 hidden h-[100svh] shrink-0 flex-col border-r border-ink-100 bg-white transition-[width] lg:flex", collapsed ? "w-[92px]" : "w-[272px]")}>
        <div className={cn("flex h-[88px] items-center border-b border-ink-100 px-5", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && <Logo />}
          <button onClick={() => setCollapsed((c) => !c)} className="grid h-10 w-10 place-items-center rounded-xl text-ink-400 hover:bg-ink-50" aria-label={collapsed ? "Expandir menu" : "Recolher menu"}>
            {collapsed ? <ChevronsRight className="h-5 w-5" /> : <ChevronsLeft className="h-5 w-5" />}
          </button>
        </div>
        {!collapsed && <UnitSwitcher className="block border-b border-ink-100 p-4" />}
        <div className="flex-1 overflow-y-auto p-4"><NavItems collapsed={collapsed} /></div>
        <div className="border-t border-ink-100 p-4">
          <div className={cn("flex items-center gap-3", collapsed && "justify-center")}>
            <StoreAvatar name={restaurant?.name ?? "S"} color={restaurant?.brand_color} size={40} className="rounded-xl" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{restaurant?.name}</p>
                <p className="truncate text-xs text-ink-400">{restaurant?.category}</p>
              </div>
            )}
            {!collapsed && (
              <button onClick={out} className="grid h-10 w-10 place-items-center rounded-xl text-ink-400 hover:bg-ink-50" aria-label="Sair">
                <LogOut className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* topo (celular) */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-ink-100 bg-white/95 px-4 backdrop-blur safe-t lg:hidden">
        <button onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-ink-50" aria-label="Abrir menu">
          <Menu className="h-6 w-6" />
        </button>
        <span className="font-display font-bold">{current?.label ?? "Stamply"}</span>
        <NavLink to="/restaurant/qr-venda" className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500 text-white" aria-label="Gerar QR de venda">
          <Zap className="h-5 w-5" />
        </NavLink>
      </header>

      <AnimatePresence>
        {open && (
          <div key="menu-celular" className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-ink-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col bg-white"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", damping: 30, stiffness: 320 }}
            >
              <div className="flex h-20 items-center justify-between border-b border-ink-100 px-5">
                <Logo />
                <button onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-ink-50" aria-label="Fechar menu"><X className="h-5 w-5" /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-4"><NavItems animated={false} onNavigate={() => setOpen(false)} /></div>
              <div className="flex items-center gap-3 border-t border-ink-100 p-4 safe-b">
                <StoreAvatar name={restaurant?.name ?? "S"} color={restaurant?.brand_color} size={40} className="rounded-xl" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold">{restaurant?.name}</p>
                <button onClick={out} className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-ink-500 hover:bg-ink-50"><LogOut className="h-4 w-4" /> Sair</button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-10">
        <div className="mx-auto max-w-6xl">
          <UnitSwitcher className="mb-4 block lg:hidden" />
          {role !== "staff" && pathname !== "/restaurant/plano" && <BillingBanner />}
          <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
