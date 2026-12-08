import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/format";
import { readTheme, saveTheme, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Seguir o celular", icon: Monitor }
];

/** Perfil > Aparência: escolha salva só neste navegador. */
export function Appearance() {
  const [choice, setChoice] = useState<ThemeChoice>(() => readTheme(localStorage));
  const pick = (c: ThemeChoice) => { setChoice(c); saveTheme(c); };
  return (
    <section aria-labelledby="look-t" className="rounded-3xl bg-surface p-5 ring-1 ring-line">
      <h2 id="look-t" className="text-lg font-bold">Aparência</h2>
      <p className="mb-3 text-sm text-muted">Vale só neste aparelho.</p>
      <div role="radiogroup" aria-labelledby="look-t" className="grid grid-cols-3 gap-2">
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label key={value} className={cn("flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl px-2 text-center text-sm font-semibold ring-1 transition",
            choice === value ? "bg-brand-500 text-navy ring-brand-500" : "bg-subtle text-fg ring-line")}>
            <input type="radio" name="theme" className="sr-only" value={value} checked={choice === value} onChange={() => pick(value)} />
            <Icon className="h-5 w-5" aria-hidden />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}
