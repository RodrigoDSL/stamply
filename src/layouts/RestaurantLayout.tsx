import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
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
  PlugZap,
  IdCard,
  Bell
} from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn, initials } from "@/lib/format";
import { canOpen } from "@/lib/access";
import { Spinner } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { BillingBanner } from "@/components/BillingBanner";
import { UnitSwitcher } from "@/components/UnitSwitcher";
import { usePartnerArea } from "@/lib/area";
import { PinGate } from "@/components/PinGate";
import { CounterLayout } from "@/layouts/CounterLayout";
import { MyStampsLink } from "@/components/AreaLinks";
import { NoticesBell } from "@/components/StoreNotices";

type Item = { to: string; label: string; icon: typeof BarChart3; end?: boolean; group: string };
const items: Item[] = [
  { to: "/restaurant", label: "Início", icon: BarChart3, end: true, group: "Operação" },
  { to: "/restaurant/caixa", label: "Modo Caixa", icon: MonitorSmartphone, group: "Operação" },
  { to: "/restaurant/qr-venda", label: "QR de venda", icon: Zap, group: "Operação" },
  { to: "/restaurant/validar", label: "Validar resgate", icon: ScanLine, group: "Operação" },
  { to: "/restaurant/resgates", label: "Resgates", icon: ReceiptText, group: "Operação" },
  { to: "/restaurant/avisos", label: "Avisos", icon: Bell, group: "Operação" },
  { to: "/restaurant/clientes", label: "Clientes", icon: Users, group: "Fidelidade" },
  { to: "/restaurant/recompensas", label: "Recompensas", icon: Gift, group: "Fidelidade" },
  { to: "/restaurant/risco", label: "Clientes em risco", icon: HeartPulse, group: "Fidelidade" },
  { to: "/restaurant/campanhas", label: "Campanhas", icon: Megaphone, group: "Fidelidade" },
  { to: "/restaurant/nps", label: "Satisfação (NPS)", icon: Smile, group: "Fidelidade" },
  { to: "/restaurant/cardapio", label: "Cardápio", icon: UtensilsCrossed, group: "Fidelidade" },
  { to: "/restaurant/equipe", label: "Equipe", icon: IdCard, group: "Gestão" },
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

/** Logo da loja (ou as iniciais); leva ao perfil quem pode editá-lo. */
function StoreMark({ children, className }: { children?: ReactNode; className?: string }) {
  const { restaurant, role } = useAuth();
  const name = restaurant?.name ?? "Stamply";
  const body = (
    <>
      <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg" aria-hidden>
        <Photo src={restaurant?.logo_url} alt="" color={restaurant?.brand_color} fallback={<span className="font-display text-xs font-bold">{initials(name)}</span>} />
      </span>
      {children}
    </>
  );
  const box = cn("flex min-w-0 items-center gap-3 rounded-lg", className);
  return canOpen(role, "/restaurant/configuracoes")
    ? <Link to="/restaurant/configuracoes" title="Perfil da loja" aria-label={`Perfil da loja ${name}`} className={cn(box, "hover:bg-white/5")}>{body}</Link>
    : <div className={box}>{body}</div>;
}

const TABS = [
  { to: "/restaurant", label: "Resumo", icon: BarChart3, end: true },
  { to: "/restaurant/clientes", label: "Clientes", icon: Users },
  { to: "/restaurant/qr-venda", label: "Dar selos", icon: Zap, main: true },
  { to: "/restaurant/validar", label: "Resgatar", icon: ScanLine }
];

/** Barra de baixo do celular: o que a loja usa o dia todo, a um toque. */
function BottomTabs({ onMore }: { onMore: () => void }) {
  const { role } = useAuth();
  const base = "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface/95 px-1 pt-1 backdrop-blur safe-b print:hidden lg:hidden" aria-label="Atalhos do painel">
      {TABS.filter((t) => canOpen(role, t.to)).map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cn(base, isActive ? "text-accent" : "text-muted")}>
          <span className={cn("grid place-items-center", t.main ? "h-9 w-12 rounded-xl bg-brand-500 text-navy" : "h-7 w-7")}><t.icon className="h-5 w-5" /></span>
          {t.label}
        </NavLink>
      ))}
      <button type="button" onClick={onMore} className={cn(base, "text-muted")}>
        <span className="grid h-7 w-7 place-items-center"><Menu className="h-5 w-5" /></span>
        Mais
      </button>
    </nav>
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

/** Cada cargo tem a sua tela: atendente fica no balcão; gerente e dono têm o painel. */
export function RestaurantLayout() {
  return useAuth().role === "staff" ? <CounterLayout /> : <PanelLayout />;
}

function PanelLayout() {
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
          <MyStampsLink collapsed={collapsed} className="w-full" />
          <div className={cn("flex items-center gap-3 rounded-lg p-2", collapsed && "justify-center")}>
            <StoreMark className={collapsed ? undefined : "flex-1"}>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">{restaurant?.name}</span>
                  <span className="block truncate text-xs text-ink-400">{role === "manager" ? "Gerente" : "Dono"}</span>
                </span>
              )}
            </StoreMark>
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
        <div className="flex items-center"><NoticesBell dark /><StoreMark className="p-1" /></div>
      </header>
      <BottomTabs onMore={() => setOpen(true)} />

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
              <MyStampsLink className="mx-3" />
              <NavLink to="/parceiros/ajuda" className="mx-3 mb-2 flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-[14px] font-medium text-ink-300 hover:bg-white/5 hover:text-white">
                <LifeBuoy className="h-[18px] w-[18px]" /> Ajuda e suporte
              </NavLink>
              <div className="flex items-center gap-3 border-t border-white/10 p-4 safe-b">
                <StoreMark className="flex-1"><span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{restaurant?.name}</span></StoreMark>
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
            <NoticesBell />
            <NavLink to="/parceiros/ajuda" className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-fg">
              <LifeBuoy className="h-4 w-4" /> Ajuda
            </NavLink>
            {canOpen(role, "/restaurant/validar") && (
              <NavLink to="/restaurant/validar" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-fg hover:bg-subtle">
                <ScanLine className="h-4 w-4" /> Validar resgate
              </NavLink>
            )}
            <NavLink to="/restaurant/qr-venda" className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-navy hover:bg-brand-400">
              <Zap className="h-4 w-4" /> Novo QR de venda
            </NavLink>
          </div>
        </header>
        <main className="px-4 pb-28 pt-6 sm:px-8 lg:py-8">
          <div className="mx-auto max-w-6xl">
            <UnitSwitcher className="mb-4 block lg:hidden" />
            {role !== "staff" && pathname !== "/restaurant/plano" && <BillingBanner />}
            <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
              <PinGate><Outlet /></PinGate>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
