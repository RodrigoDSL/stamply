import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/format";

/** Atalhos fixos no topo que levam a cada parte da página e acompanham a rolagem. */
export function SectionTabs({ tabs, topMenu = true }: { tabs: { id: string; label: string }[]; /** a tela tem o menu do topo no computador */ topMenu?: boolean }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const ids = tabs.map((t) => t.id).join();
  useEffect(() => {
    const on = () => {
      const seen = ids.split(",").filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 200);
      const end = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setActive(end ? ids.split(",").pop()! : seen.pop() ?? ids.split(",")[0]!);
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [ids]);
  if (tabs.length < 2) return null;
  const go = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  return (
    <nav aria-label="Partes da página" className={cn("no-scrollbar sticky top-14 z-20 -mx-5 flex gap-1 overflow-x-auto border-b border-line bg-canvas/95 px-5 backdrop-blur", topMenu && "lg:top-[124px]")}>
      {tabs.map((t) => (
        <button key={t.id} type="button" onClick={() => go(t.id)} aria-current={active === t.id ? "true" : undefined}
          className={cn("relative min-h-[48px] shrink-0 px-3 text-sm font-semibold transition-colors", active === t.id ? "text-accent" : "text-muted")}>
          {t.label}
          {active === t.id && <motion.span layoutId="loja-aba" className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-brand-500" />}
        </button>
      ))}
    </nav>
  );
}
