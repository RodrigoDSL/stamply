import { useId, useState } from "react";
import { CARD_SIZE, prizesPerYear } from "@/lib/prizeMath";

const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

function Slider({ label, value, min, max, step = 1, show, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; show: string; onChange: (n: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-lg font-semibold">{label}</label>
        <output htmlFor={id} className="shrink-0 font-display text-3xl font-extrabold">{show}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={show}
        onChange={(e) => onChange(Number(e.target.value))} className="mt-2 h-11 w-full cursor-pointer accent-brand-500" />
    </div>
  );
}

/** "Quanto as suas visitas já valem": o resultado sai num cupom de caixa. */
export function PrizeReceipt() {
  const [visits, setVisits] = useState(6);
  const [price, setPrice] = useState(15);
  const r = prizesPerYear(visits, price);
  const rows = [["Visitas no ano", String(r.visits)], ["Selos por prêmio", String(CARD_SIZE)], ["Valor de cada prêmio", money(price)]];

  return (
    <section id="conta" aria-labelledby="ct-t" className="scroll-mt-6 bg-ink-50">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-24 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <h2 id="ct-t" className="max-w-[16ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Você já vai lá. Agora isso vira prêmio.</h2>
          <p className="mt-4 max-w-[48ch] text-lg text-ink-500">Mexa nos dois controles e veja quanto as visitas que você já faz renderiam em um ano.</p>
          <div className="mt-10 max-w-[520px] space-y-8">
            <Slider label="Visitas por mês nas suas lojas" value={visits} min={1} max={30} show={`${visits}`} onChange={setVisits} />
            <Slider label="Quanto vale o prêmio" value={price} min={5} max={80} step={5} show={money(price)} onChange={setPrice} />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[360px] [filter:drop-shadow(0_10px_22px_rgba(31,42,68,.14))]">
          <div className="coupon-edge bg-white px-8 py-10 text-navy">
            <p className="text-center font-display text-xl font-bold">Seu ano no Stamply</p>
            <dl className="mt-6 space-y-2 border-y-2 border-dashed border-ink-200 py-5">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4"><dt className="text-ink-500">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>
              ))}
            </dl>
            <div aria-live="polite" className="pt-5">
              <p className="flex items-baseline justify-between gap-4"><span className="font-semibold">Prêmios</span><span className="font-display text-5xl font-extrabold tabular-nums">{r.prizes}</span></p>
              <p className="mt-2 flex items-baseline justify-between gap-4"><span className="font-semibold">Total em prêmios</span><span className="font-display text-3xl font-extrabold tabular-nums text-brand-700">{money(r.value)}</span></p>
            </div>
            <p className="mt-6 text-sm text-ink-500">Simulação com 1 selo por visita e cartela de {CARD_SIZE}. Cada loja define os próprios selos e prêmios.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
