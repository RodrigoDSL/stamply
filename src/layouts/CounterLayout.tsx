import { Suspense } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LifeBuoy, LogOut, MonitorSmartphone, ScanLine, Zap } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn, initials } from "@/lib/format";
import { usePartnerArea } from "@/lib/area";
import { Spinner } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { UnitSwitcher } from "@/components/UnitSwitcher";
import { MyStampsLink } from "@/components/AreaLinks";
import { PinGate, useCounter } from "@/components/PinGate";

const TABS = [
  { to: "/restaurant/caixa", label: "Modo Caixa", icon: MonitorSmartphone },
  { to: "/restaurant/qr-venda", label: "Dar selos", icon: Zap },
  { to: "/restaurant/validar", label: "Validar resgate", icon: ScanLine }
];

/** Tela do atendente: só o balcão, sem o menu do painel. */
export function CounterLayout() {
  const { restaurant, signOut } = useAuth();
  const { on, person } = useCounter();
  const nav = useNavigate();
  usePartnerArea();
  const ready = !on || !!person; // com PIN, os botões só aparecem depois de a pessoa se identificar
  const out = async () => {
    await signOut();
    nav("/restaurant/login", { replace: true });
  };
  const tab = (big: boolean) => ({ isActive }: { isActive: boolean }) => big
    ? cn("flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-semibold", isActive ? "bg-brand-500 text-navy" : "text-ink-300 hover:bg-white/10 hover:text-white")
    : cn("flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold", isActive ? "text-accent" : "text-muted");

  return (
    <div className="min-h-[100svh] bg-canvas">
      <header className="sticky top-0 z-30 bg-ink-950 text-white safe-t">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg" aria-hidden>
              <Photo src={restaurant?.logo_url} alt="" color={restaurant?.brand_color} fallback={<span className="font-display text-xs font-bold">{initials(restaurant?.name ?? "Stamply")}</span>} />
            </span>
            <span className="truncate font-display font-bold">{restaurant?.name}</span>
          </div>
          {ready && <nav className="hidden gap-1 md:flex" aria-label="Balcão">{TABS.map((t) => <NavLink key={t.to} to={t.to} className={tab(true)}><t.icon className="h-5 w-5" /> {t.label}</NavLink>)}</nav>}
          <div className="flex shrink-0 items-center">
            <MyStampsLink collapsed className="h-11 w-11" />
            <Link to="/parceiros/ajuda" className="grid h-11 w-11 place-items-center rounded-lg text-ink-300 hover:bg-white/10 hover:text-white" aria-label="Ajuda" title="Ajuda"><LifeBuoy className="h-5 w-5" /></Link>
            {/* no tablet com PIN, sair da conta fecharia o balcão para todos */}
            {!on && <button type="button" onClick={out} className="grid h-11 w-11 place-items-center rounded-lg text-ink-300 hover:bg-white/10 hover:text-white" aria-label="Sair" title="Sair"><LogOut className="h-5 w-5" /></button>}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-8 md:pb-10">
        <UnitSwitcher className="mb-4 block" />
        <Suspense fallback={<div className="grid h-[60svh] place-items-center"><Spinner /></div>}>
          <PinGate><Outlet /></PinGate>
        </Suspense>
      </main>
      {ready && <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface px-1 pt-1 safe-b print:hidden md:hidden" aria-label="Balcão">{TABS.map((t) => <NavLink key={t.to} to={t.to} className={tab(false)}><t.icon className="h-6 w-6" /> {t.label}</NavLink>)}</nav>}
    </div>
  );
}
