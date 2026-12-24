import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Coffee, Croissant, Fish, Gift, IceCreamBowl, Pizza, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";

type Place = { id: string; label: string; icon: LucideIcon; store: string; initials: string; prize: string };

// lojas fictícias, só para a demonstração
const PLACES: Place[] = [
  { id: "cafe", label: "Café", icon: Coffee, store: "Café Grão Fino", initials: "GF", prize: "um café grátis" },
  { id: "pizza", label: "Pizza", icon: Pizza, store: "Forno da Praça", initials: "FP", prize: "uma pizza broto" },
  { id: "acai", label: "Açaí", icon: IceCreamBowl, store: "Açaí da Orla", initials: "AO", prize: "um açaí de 300 ml" },
  { id: "padaria", label: "Padaria", icon: Croissant, store: "Pão da Vila", initials: "PV", prize: "um combo de café da manhã" },
  { id: "sushi", label: "Sushi", icon: Fish, store: "Sushi Mirante", initials: "SM", prize: "um temaki" }
];
const SIZE = 10;
const START = 7;

/** Cartela de demonstração: o visitante escolhe o lugar, carimba e troca pelo prêmio. */
export function StampPlay() {
  const reduce = useReducedMotion();
  const [place, setPlace] = useState(PLACES[0]);
  const [stamps, setStamps] = useState(START);
  const [redeemed, setRedeemed] = useState(false);
  const [touched, setTouched] = useState(false);
  const full = stamps >= SIZE;
  const missing = SIZE - stamps;

  const pick = (p: Place) => { setPlace(p); setStamps(START); setRedeemed(false); setTouched(true); };
  const act = () => {
    setTouched(true);
    if (full) { setStamps(0); setRedeemed(true); return; }
    setRedeemed(false);
    setStamps((n) => Math.min(SIZE, n + 1));
  };

  const status = redeemed ? `Prêmio entregue: ${place.prize}. A cartela recomeça.`
    : full ? `Cartela completa! Você ganhou ${place.prize}.`
    : `${missing === 1 ? "Falta 1 selo" : `Faltam ${missing} selos`} para ${place.prize}`;

  return (
    <div className="mx-auto w-full max-w-[480px]">
      <div role="group" aria-label="Escolha um tipo de lugar" className="mb-5 flex flex-wrap justify-center gap-2">
        {PLACES.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === place.id} onClick={() => pick(p)}
            className={cn("inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold focus-visible:outline-navy",
              p.id === place.id ? "bg-navy text-white" : "bg-white/25 text-navy hover:bg-white/45")}>
            <p.icon className="h-4 w-4" aria-hidden /> {p.label}
          </button>
        ))}
      </div>

      <div className="ticket-wrap mx-auto max-w-[420px] sm:rotate-[-2deg]">
        <div className="ticket bg-white text-navy" style={{ ["--notch-y" as string]: "112px" }}>
          <div className="flex h-[112px] items-center gap-4 px-6">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-navy font-display text-xl font-bold text-white" aria-hidden>{place.initials}</div>
            <div className="min-w-0">
              <p className="font-display text-xl font-bold">{place.store}</p>
              <p className="text-sm leading-snug text-ink-500" aria-live="polite">{status}</p>
            </div>
          </div>
          <div className="mx-6 border-t-2 border-dashed border-ink-100" />
          <div className="grid grid-cols-5 gap-3 px-6 pt-6" aria-hidden>
            {Array.from({ length: SIZE }).map((_, i) => {
              const on = i < stamps;
              return (
                <div key={i} className="grid aspect-square place-items-center rounded-full border-2 border-dashed border-ink-200">
                  {on ? (
                    <motion.div
                      key={`${place.id}-${i}`}
                      initial={reduce ? false : { scale: 2.1, opacity: 0 }}
                      animate={{ scale: 1.08, opacity: 1, rotate: ((i * 37) % 17) - 8 }}
                      transition={{ delay: touched ? 0 : 0.4 + i * 0.12, type: "spring", stiffness: 420, damping: 16 }}
                      className="grid h-full w-full place-items-center rounded-full bg-brand-500 shadow-[inset_0_-3px_0_rgba(0,0,0,.12)]"
                    >
                      <place.icon className="h-1/2 w-1/2 text-navy" strokeWidth={2.4} />
                    </motion.div>
                  ) : i === SIZE - 1 && <Gift className="h-1/2 w-1/2 text-brand-600" />}
                </div>
              );
            })}
          </div>
          <div className="p-6">
            <button type="button" onClick={act}
              className={cn("flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-lg font-semibold",
                full ? "bg-brand-500 text-navy hover:bg-brand-400" : "bg-navy text-white hover:bg-navy/90")}>
              {full ? <><Gift className="h-5 w-5" aria-hidden /> Trocar pelo prêmio</> : "Ganhar um selo"}
            </button>
          </div>
        </div>
      </div>
      <p className="mt-5 text-center text-sm text-navy/75">Demonstração com lojas fictícias. Pode tocar.</p>
    </div>
  );
}
