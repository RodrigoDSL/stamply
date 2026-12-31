import { useState } from "react";
import { formatPrice } from "@/lib/billing";
import { visitsToPay } from "@/lib/payback";
import type { PublicPlan } from "@/lib/usePlans";
import { Slider } from "./Slider";

/** Quantas visitas a mais no mês pagam cada plano. O dono mexe nos próprios números. */
export function PaybackCalc({ plans }: { plans: PublicPlan[] }) {
  const [ticket, setTicket] = useState(30);
  const [margin, setMargin] = useState(30);
  return (
    <section id="conta" aria-labelledby="ct-t" className="scroll-mt-6 bg-brand-500">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-24 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h2 id="ct-t" className="max-w-[16ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Quantas visitas pagam o Stamply?</h2>
          <p className="mt-4 max-w-[46ch] text-lg">Coloque os números da sua loja. A conta mostra quantas visitas a mais no mês cobrem a mensalidade.</p>
          <div className="mt-10 max-w-[520px] space-y-8 rounded-3xl bg-white p-6 sm:p-8">
            <Slider label="Gasto médio por visita" value={ticket} min={10} max={150} step={5} show={`R$ ${ticket}`} onChange={setTicket} />
            <Slider label="Quanto sobra de cada venda" value={margin} min={5} max={80} step={5} show={`${margin}%`} onChange={setMargin} />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[420px] [filter:drop-shadow(0_14px_26px_rgba(31,42,68,.28))]">
          <div className="coupon-edge bg-white px-8 py-10" aria-live="polite">
            <p className="text-center font-display text-xl font-bold">Para pagar a mensalidade</p>
            {plans.length ? plans.map((p) => {
              const n = visitsToPay(p.price_cents, ticket, margin);
              return n === null ? null : (
                <div key={p.id} className="mt-6 border-t-2 border-dashed border-ink-200 pt-6">
                  <p className="text-ink-500">Plano {p.name}, {formatPrice(p.price_cents)}</p>
                  <p className="mt-1 flex items-baseline gap-2"><span className="font-display text-6xl font-extrabold tabular-nums">{n}</span><span className="text-lg font-semibold">{n === 1 ? "visita a mais" : "visitas a mais"} no mês</span></p>
                </div>
              );
            }) : <p className="mt-6 border-t-2 border-dashed border-ink-200 pt-6 text-center text-ink-500">Os preços não carregaram. Atualize a página para ver a conta.</p>}
            <p className="mt-6 text-sm text-ink-500">Simulação. Não inclui o custo dos prêmios, que você define.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
