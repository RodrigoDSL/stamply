import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { forwardRef, useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn, initials } from "@/lib/format";

/* ---------- Botão ---------- */
type Variant = "primary" | "dark" | "ghost" | "outline" | "danger" | "soft";
const variants: Record<Variant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-glow",
  dark: "bg-ink-800 text-white hover:bg-ink-700",
  ghost: "bg-transparent text-ink-700 hover:bg-ink-100",
  outline: "bg-white text-brand-600 border-2 border-brand-500 hover:bg-brand-50",
  danger: "bg-red-600 text-white hover:bg-red-700",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100"
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "sm" | "md" | "lg"; icon?: ReactNode }
>(function Button({ variant = "primary", loading, size = "md", icon, className, children, disabled, ...rest }, ref) {
  const sizes = { sm: "min-h-[38px] px-3.5 text-sm rounded-xl", md: "min-h-[46px] px-5 rounded-2xl", lg: "min-h-[54px] px-6 text-lg rounded-2xl" };
  return (
    <motion.button
      ref={ref}
      whileTap={{ scale: disabled || loading ? 1 : 0.97 }}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed select-none",
        sizes[size],
        variants[variant],
        className
      )}
      disabled={disabled || loading}
      {...(rest as object)}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : icon}
      {children}
    </motion.button>
  );
});

/* ---------- Campos ---------- */
export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <p className="mt-1.5 text-sm text-red-600">{error}</p> : hint ? <p className="mt-1.5 text-sm text-ink-400">{hint}</p> : null}
    </div>
  );
}

export function Switch({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <label htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4">
      <span className="text-sm font-medium text-ink-700">{label}</span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-brand-500" : "bg-ink-200")}
      >
        <motion.span layout className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow", checked ? "right-1" : "left-1")} />
      </button>
    </label>
  );
}

/** Seletor segmentado (abas compactas). */
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-2xl bg-ink-100 p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("relative min-h-[38px] rounded-xl px-4 text-sm font-semibold transition-colors", value === o.value ? "text-ink-800" : "text-ink-400")}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-xl bg-white shadow-sm" />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- Estados ---------- */
export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn("h-6 w-6 animate-spin text-brand-500", className)} />;

export function FullScreenLoader() {
  return (
    <div className="grid min-h-[100svh] place-items-center bg-ink-50">
      <motion.img src="/icons/icon.svg" alt="" className="h-16 w-16" animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-ink-100", className)} />;
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="dash-box flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-ink-100 text-ink-400">{icon}</div>
      <p className="font-display text-lg font-bold text-ink-700">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-400">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "brand" | "ok" | "warn" | "error" | "ink"; children: ReactNode }) {
  const t = {
    neutral: "bg-ink-100 text-ink-600",
    brand: "bg-brand-50 text-brand-700",
    ok: "bg-emerald-50 text-emerald-700",
    warn: "bg-amber-50 text-amber-700",
    error: "bg-red-50 text-red-700",
    ink: "bg-ink-800 text-white"
  }[tone];
  return <span className={cn("chip", t)}>{children}</span>;
}

/* ---------- Avatar da loja ---------- */
export function StoreAvatar({ name, color, size = 56, className }: { name: string; color?: string; size?: number; className?: string }) {
  return (
    <div
      className={cn("grid shrink-0 place-items-center rounded-2xl font-display font-bold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(135deg, ${color || "#FF7A00"}, ${color || "#FF7A00"}cc)` }}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}

/* ---------- Modal / folha inferior ---------- */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-ink-950/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            className={cn(
              "relative max-h-[92svh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5 safe-b sm:rounded-[28px] sm:p-7",
              wide ? "sm:max-w-2xl" : "sm:max-w-lg"
            )}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-100 sm:hidden" />
            <div className="mb-4 flex items-start justify-between gap-4">
              {title && <h2 className="text-xl font-bold">{title}</h2>}
              <button onClick={onClose} className="-mr-2 -mt-1 grid h-10 w-10 place-items-center rounded-xl text-ink-400 hover:bg-ink-50" aria-label="Fechar">
                <X className="h-5 w-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Cabeçalho de página do painel ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight sm:text-[32px]">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Transição de página ---------- */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease: "easeOut" }} className={className}>
      {children}
    </motion.div>
  );
}
