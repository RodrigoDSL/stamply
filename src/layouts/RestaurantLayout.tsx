import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3, ChevronsLeft, ChevronsRight, Gift, LogOut, Megaphone, Menu, ReceiptText, ScanLine, Settings, Users, UtensilsCrossed, X, Zap,
  Printer,
  MonitorSmartphone,
  LifeBuoy,
  FileBarChart,
  CreditCard,
  HeartPulse,
  ShieldCheck,
  Smile,
  PlugZap
} from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/format";
import { canOpen } from "@/lib/access";
import { Spinner, StoreAvatar } from "@/components/ui";
import { BillingBanner } from "@/components/BillingBanner";
import { UnitSwitcher } from "@/components/UnitSwitcher";
import { usePartnerArea } from "@/lib/area";

type Item = { to: string; label: string; icon: typeof BarChart3; end?: boolean; group: string };
const items: Item[] = [
  { to: "/restaurant", label: "Início", icon: BarChart3, end: true, group: "Operação" },
  { to: "/restaurant/caixa", label: "Modo Caixa", icon: MonitorSmartphone, group: "Operação" },
  { to: "/restaurant/qr-venda", label: "QR de venda", icon: Zap, group: "Operação" },
  { to: "/restaurant/validar", label: "Validar resgate", icon: ScanLine, group: "Operação" },
  { to: "/restaurant/resgates", label: "Resgates", icon: ReceiptText, group: "Operação" },
  { to: "/restaurant/clientes", label: "Clientes", icon: Users, group: "Fidelidade" },
  { to: "/restaurant/recompensas", label: "Recompensas", icon: Gift, group: "Fidelidade" },
  { to: "/restaurant/risco", label: "Clientes em risco", icon: HeartPulse, group: "Fidelidade" },
  { to: "/restaurant/campanhas", label: "Campanhas", icon: Megaphone, group: "Fidelidade" },
  { to: "/restaurant/nps", label: "Satisfação (NPS)", icon: Smile, group: "Fidelidade" },
  { to: "/restaurant/cardapio", label: "Cardápio", icon: UtensilsCrossed, group: "Fidelidade" },
  { to: "/restaurant/relatorios", label: "Relatórios", icon: FileBarChart, group: "Gestão" },
  { to: "/restaurant/seguranca", label: "Segurança", icon: ShieldCheck, group: "Gestão" },
  { to: "/restaurant/integracoes", label: "Integrações", icon: PlugZap, group: "Gestão" },
  { to: "/restaurant/kit", label: "Kit de divulgação", icon: Printer, group: "Gestão" },
  { to: "/restaurant/plano", label: "Plano", icon: CreditCard, group: "Gestão" },
  { to: "/restaurant/configuracoes", label: "Configurações", icon: Settings, group: "Gestão" }
];
const GROUPS = ["Operação", "Fidelidade", "Gestão"];

/** Marca do portal: logo + selo "Parceiros", sempre sobre o fundo escuro da lateral. */
function PartnerBrand({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-lg font-extrabold text-white">Stamply</span>
          <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[.18em] text-brand-300">Parceiros</span>
        </span>
      )}
    </span>
  );
}

function NavItems({ collapsed, onNavigate, animated = true }: { collapsed?: boolean; onNavigate?: () => void; animated?: boolean }) {
  const { role } = useAuth();
  // funcionário vê só as telas do caixa
  const visible = items.filter((it) => canOpen(role, it.to));
  return (
    <div className="space-y-6">
      {GROUPS.map((g) => {
        const list = visible.filter((it) => it.group === g);
        if (!list.length) return null;
        return (
          <div key={g}>
            {!collapsed && <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[.14em] text-ink-400">{g}</p>}
            <ul className="space-y-0.5">
              {list.map((it) => (
                <li key={it.to}>
                  <NavLink
                    to={it.to}
                    end={it.end}
                    onClick={onNavigate}
                    title={collapsed ? it.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        "relative flex min-h-[42px] items-center gap-3 rounded-lg px-3 text-[14px] font-medium transition-colors",
                        isActive ? "text-white" : "text-ink-300 hover:bg-white/5 hover:text-white",
                        collapsed && "justify-center px-0"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && !animated && <span className="absolute inset-0 rounded-lg bg-white/10" />}
                        {/* layoutId só na lateral do desktop: no menu do celular, o destaque animado surgindo no item novo
                            enquanto o menu sai impedia o AnimatePresence de remover a camada (fixed inset-0), que bloqueava os toques */}
                        {isActive && animated && (
                          <motion.span layoutId="rnav" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: "spring", stiffness: 400, damping: 34 }} />
                        )}
                        {isActive && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-brand-400" />}
                        <it.icon className={cn("relative h-[18px] w-[18px] shrink-0", isActive && "text-brand-300")} />
                        {!collapsed && <span className="relative">{it.label}</span>}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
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
  // paleta do Portal do Parceiro também vale para o que abre fora desta árvore (avisos, janelas)
  usePartnerArea();
  const current = items.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));

  const out = async () => {
    await signOut();
    nav("/restaurant/login", { replace: true });
  };

  return (
    <div className="min-h-[100svh] bg-canvas lg:flex">
      {/* lateral (desktop) */}
      <aside className={cn("sticky top-0 hidden h-[100svh] shrink-0 flex-col bg-ink-950 transition-[width] lg:flex", collapsed ? "w-[76px]" : "w-[256px]")}>
        <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
          <PartnerBrand compact={collapsed} />
          {!collapsed && (
            <button onClick={() => setCollapsed(true)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-white/5 hover:text-white" aria-label="Recolher menu">
              <ChevronsLeft className="h-5 w-5" />
            </button>
          )}
        </div>
        {collapsed && (
          <button onClick={() => setCollapsed(false)} className="mx-auto mb-2 grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-white/5 hover:text-white" aria-label="Expandir menu">
            <ChevronsRight className="h-5 w-5" />
          </button>
        )}
        {!collapsed && <UnitSwitcher className="block px-4 pb-3" />}
        <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Menu do parceiro"><NavItems collapsed={collapsed} /></nav>
        <div className="border-t border-white/10 p-3">
          <div className={cn("flex items-center gap-3 rounded-lg p-2", collapsed && "justify-center")}>
            <StoreAvatar name={restaurant?.name ?? "S"} color={restaurant?.brand_color} size={36} className="rounded-lg" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{restaurant?.name}</p>
                <p className="truncate text-xs text-ink-400">{restaurant?.category}</p>
              </div>
            )}
            {!collapsed && (
              <button onClick={out} className="grid h-9 w-9 place-items-center rounded-lg text-ink-400 hover:bg-white/5 hover:text-white" aria-label="Sair">
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* topo (celular) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink-950 px-3 text-white safe-t lg:hidden">
        <button onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/10" aria-label="Abrir menu">
          <Menu className="h-6 w-6" />
        </button>
        <span className="font-display font-bold">{current?.label ?? "Stamply"}</span>
        <NavLink to="/restaurant/qr-venda" className="grid h-10 w-10 place-items-center rounded-lg bg-brand-500 text-white" aria-label="Gerar QR de venda">
          <Zap className="h-5 w-5" />
        </NavLink>
      </header>

      <AnimatePresence>
        {open && (
          <div key="menu-celular" className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-ink-950/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="absolute inset-y-0 left-0 flex w-[86%] max-w-[300px] flex-col bg-ink-950"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", damping: 30, stiffness: 320 }}
            >
              <div className="flex h-16 items-center justify-between px-4">
                <PartnerBrand />
                <button onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center rounded-lg text-ink-300 hover:bg-white/10" aria-label="Fechar menu"><X className="h-5 w-5" /></button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Menu do parceiro"><NavItems animated={false} onNavigate={() => setOpen(false)} /></nav>
              <NavLink to="/parceiros/ajuda" className="mx-3 mb-2 flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-[14px] font-medium text-ink-300 hover:bg-white/5 hover:text-white">
                <LifeBuoy className="h-[18px] w-[18px]" /> Ajuda e suporte
              </NavLink>
              <div className="flex items-center gap-3 border-t border-white/10 p-4 safe-b">
                <StoreAvatar name={restaurant?.name ?? "S"} color={restaurant?.brand_color} size={36} className="rounded-lg" />
                <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{restaurant?.name}</p>
                <button onClick={out} className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-sm font-semibold text-ink-300 hover:bg-white/10"><LogOut className="h-4 w-4" /> Sair</button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="min-w-0 flex-1">
        {/* barra superior (desktop): onde estou + atalhos do caixa */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-line bg-surface/90 px-8 backdrop-blur lg:flex">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">Portal do Parceiro</span>
            <span className="text-ink-300">/</span>
            <span className="font-semibold text-fg">{current?.label ?? "Início"}</span>
          </div>
          <div className="flex items-center gap-2">
            <NavLink to="/parceiros/ajuda" className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-fg">
              <LifeBuoy className="h-4 w-4" /> Ajuda
            </NavLink>
            {canOpen(role, "/restaurant/validar") && (
              <NavLink to="/restaurant/validar" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-fg hover:bg-subtle">
                <ScanLine className="h-4 w-4" /> Validar resgate
              </NavLink>
            )}
            <NavLink to="/restaurant/qr-venda" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
              <Zap className="h-4 w-4" /> Novo QR de venda
            </NavLink>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">
            <UnitSwitcher className="mb-4 block lg:hidden" />
            {role !== "staff" && pathname !== "/restaurant/plano" && <BillingBanner />}
            <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
