import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/format";

export type NavItem = readonly [href: string, label: string];

/** Topo dos sites públicos: logo, seções (menu no celular) e as ações de cada público. */
export function SiteHeader({ home, tag, nav, actions, onDark = false }: {
  home: string; tag?: string; nav: readonly NavItem[]; actions: ReactNode; onDark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const hover = onDark ? "hover:bg-white/10" : "hover:bg-white/30";
  return (
    <div className={onDark ? "text-white" : "text-navy"}>
      <header className="flex h-20 items-center justify-between gap-3">
        <Link to={home} aria-label={tag ? `Stamply ${tag}, início` : "Stamply, início"} className="flex items-center gap-2.5">
          <Logo light={onDark} className={onDark ? undefined : "text-navy"} />
          {tag && <span className="hidden rounded-md bg-brand-500 px-2 py-0.5 text-sm font-bold text-navy sm:inline">{tag}</span>}
        </Link>
        <nav aria-label="Seções" className="hidden items-center gap-1 text-sm font-semibold lg:flex">
          {nav.map(([href, label]) => <a key={href} href={href} className={cn("rounded-lg px-3 py-2", hover)}>{label}</a>)}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          {actions}
          <button type="button" aria-expanded={open} aria-controls={menuId} aria-label={open ? "Fechar menu" : "Abrir menu"} onClick={() => setOpen(!open)}
            className={cn("grid h-11 w-11 place-items-center rounded-xl lg:hidden", hover)}>
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </header>
      {open && (
        <nav id={menuId} aria-label="Seções" className="mb-4 grid rounded-2xl bg-white p-2 font-semibold text-navy lg:hidden">
          {nav.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-[48px] items-center rounded-xl px-4 hover:bg-ink-50">{label}</a>)}
        </nav>
      )}
    </div>
  );
}
