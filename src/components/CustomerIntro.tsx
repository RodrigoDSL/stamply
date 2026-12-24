import { useState } from "react";
import { motion } from "framer-motion";
import { Badge, Gift, QrCode } from "lucide-react";
import { Seal } from "./Seal";

export const INTRO_KEY = "stamply-intro-visto";

const STEPS = [
  { icon: QrCode, title: "Escaneie no caixa", text: "Depois de pagar, leia o QR da loja pelo botão Escanear. Os selos caem na hora." },
  { icon: Badge, title: "Junte selos", text: "Cada loja tem seu cartão. Você acompanha quanto falta em Meus selos." },
  { icon: Gift, title: "Troque por prêmios", text: "Com selos suficientes, gere o QR do prêmio e mostre no caixa. Sem papel." }
];

const seen = () => { try { return localStorage.getItem(INTRO_KEY) === "1"; } catch { return true; } };

/** Três telas na primeira vez que o cliente abre o app. Só aparece uma vez por aparelho. */
export function CustomerIntro() {
  const [open, setOpen] = useState(() => !seen());
  const [i, setI] = useState(0);
  const close = () => { try { localStorage.setItem(INTRO_KEY, "1"); } catch { /* sem armazenamento */ } setOpen(false); };
  if (!open) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink-950/60 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Como funciona o Stamply">
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-ticket">
          <motion.div key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <motion.div className="mx-auto w-fit" initial={{ scale: 1.7, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 20 }}>
              <Seal size={96} color="#FF7A00"><s.icon className="h-10 w-10 text-navy" /></Seal>
            </motion.div>
            <h2 className="mt-5 text-2xl font-bold">{s.title}</h2>
            <p className="mt-2 text-muted">{s.text}</p>
          </motion.div>
        <div className="mt-6 flex justify-center gap-1.5" aria-hidden>
          {STEPS.map((_, n) => <span key={n} className={`h-2 rounded-full transition-all ${n === i ? "w-6 bg-brand-500" : "w-2 bg-line"}`} />)}
        </div>
        <div className="mt-6 flex gap-3">
          {!last && <button onClick={close} className="min-h-[48px] flex-1 rounded-2xl font-semibold text-muted">Pular</button>}
          <button onClick={() => (last ? close() : setI(i + 1))} className="min-h-[48px] flex-1 rounded-2xl bg-brand-500 font-semibold text-navy">
            {last ? "Começar" : "Próximo"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
