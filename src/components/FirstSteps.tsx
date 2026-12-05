import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Circle } from "lucide-react";
import type { Step } from "@/lib/onboarding";

/** Quadro "Primeiros passos" do painel. Some quando todos os passos estão feitos. */
export function FirstSteps({ steps }: { steps: Step[] }) {
  const done = steps.filter((x) => x.done).length;
  if (steps.length === 0 || done === steps.length) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 rounded-3xl bg-ink-800 p-6 text-white">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-white">Primeiros passos</h2>
          <p className="mt-1 text-white/70">Deixe sua loja pronta para trazer o cliente de volta.</p>
        </div>
        <p className="font-display text-lg font-bold text-brand-300">{done} de {steps.length}</p>
      </div>
      <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Progresso da configuração"
        aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <motion.div className="h-full rounded-full bg-brand-400" initial={{ width: 0 }} animate={{ width: `${(done / steps.length) * 100}%` }} transition={{ duration: 0.6, ease: "easeOut" }} />
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((x) => (
          <li key={x.id}>
            <Link to={x.to} className="flex h-full min-h-[52px] items-start gap-3 rounded-2xl bg-white/10 px-4 py-3 hover:bg-white/15">
              {x.done ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-white/40" />}
              <span>
                <span className={`block font-medium ${x.done ? "text-white/60 line-through" : ""}`}>{x.title}</span>
                {!x.done && <span className="mt-0.5 block text-sm text-white/60">{x.why}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}
