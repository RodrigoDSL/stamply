import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatPrice, PLAN_FEATURES } from "@/lib/billing";
import { SITES } from "@/lib/site";
import { cn } from "@/lib/format";

type Plan = { id: "essencial" | "pro"; name: string; price_cents: number };

// enquanto o preço não chega do banco, os cartões já ocupam o lugar
const PLACEHOLDER: Plan[] = [{ id: "essencial", name: "Essencial", price_cents: 0 }, { id: "pro", name: "Pro", price_cents: 0 }];

export function PartnerPlans() {
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    let alive = true;
    supabase.from("plans").select("id, name, price_cents").order("price_cents")
      .then(({ data }) => { if (alive) setPlans((data ?? []) as Plan[]); }, () => undefined);
    return () => { alive = false; };
  }, []);

  return (
    <section id="planos" aria-labelledby="pl-t" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:py-24">
      <h2 id="pl-t" className="font-display text-4xl font-extrabold tracking-[-.02em] sm:text-5xl">Planos</h2>
      <p className="mt-3 max-w-[52ch] text-lg text-ink-500">Teste 14 dias com tudo liberado, sem cartão. Depois você escolhe. Para os seus clientes é sempre grátis.</p>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {(plans.length ? plans : PLACEHOLDER).map((p) => {
          const pro = p.id === "pro";
          return (
            <div key={p.id} className={cn("flex flex-col rounded-3xl p-8", pro ? "bg-navy text-white" : "border-2 border-ink-100")}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className={cn("text-2xl font-bold", pro && "text-white")}>{p.name}</h3>
                {pro && <span className="rounded-full bg-brand-500 px-3 py-1 text-sm font-bold text-navy">Mais completo</span>}
              </div>
              <p className="mt-4 font-display text-5xl font-extrabold tracking-[-.02em]">
                {p.price_cents ? formatPrice(p.price_cents) : "…"}<span className={cn("text-lg font-semibold", pro ? "text-white/80" : "text-ink-500")}>/mês</span>
              </p>
              <ul className="mb-8 mt-6 space-y-3">
                {PLAN_FEATURES[p.id].map((f) => (
                  <li key={f} className="flex gap-3"><Check className={cn("h-5 w-5 shrink-0", pro ? "text-brand-400" : "text-brand-700")} aria-hidden />{f}</li>
                ))}
              </ul>
              <Link to={SITES.partner.signup} className={cn("mt-auto flex min-h-[52px] items-center justify-center rounded-xl font-semibold", pro ? "bg-brand-500 text-navy hover:bg-brand-400" : "border-2 border-navy hover:bg-ink-50")}>
                Começar o teste grátis
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
