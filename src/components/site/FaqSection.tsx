import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";

export function FaqSection({ items, helpPath }: { items: readonly (readonly [q: string, a: string])[]; helpPath: string }) {
  return (
    <section id="duvidas" aria-labelledby="dv-t" className="scroll-mt-6 bg-ink-50">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:py-24 lg:grid-cols-[1fr_1.6fr]">
        <div>
          <h2 id="dv-t" className="font-display text-4xl font-extrabold tracking-[-.02em] sm:text-5xl">Dúvidas comuns</h2>
          <p className="mt-3 text-ink-500">Não achou a resposta? Veja a <Link to={helpPath} className="font-semibold text-navy underline underline-offset-2">central de ajuda</Link>.</p>
        </div>
        <div className="divide-y divide-ink-100 self-start rounded-2xl bg-white px-6">
          {items.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {q}<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-3 max-w-[62ch] text-ink-500">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
