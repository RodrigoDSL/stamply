import { Bell, HeartPulse, ShieldCheck } from "lucide-react";

const STATS = [["Selos hoje", "128", "+12%"], ["Clientes ativos", "1.240", "+4%"], ["NPS", "62", "Muito bom"]];
const DAYS = [30, 45, 38, 60, 52, 75, 68, 90, 72, 84, 96, 80, 88, 70];
const ALERTS = [
  { icon: HeartPulse, text: "18 clientes em risco", tone: "bg-amber-50 text-amber-900" },
  { icon: ShieldCheck, text: "1 alerta de segurança", tone: "bg-red-50 text-red-800" },
  { icon: Bell, text: "Campanha enviada a 312", tone: "bg-emerald-50 text-emerald-800" }
];

/** Amostra do painel do parceiro, com dados de exemplo. Só ilustração. */
export function PanelPreview() {
  return (
    <div>
      <div className="rounded-2xl bg-white p-4 text-navy shadow-[0_24px_50px_-20px_rgba(13,19,34,.6)] sm:p-6" aria-hidden>
        <p className="font-display text-lg font-bold">Café Grão Fino</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {STATS.map(([label, value, note]) => (
            <div key={label} className="rounded-xl bg-ink-50 p-3">
              <p className="text-xs text-ink-500">{label}</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
              <p className="text-xs font-semibold text-emerald-700">{note}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1.2fr_1fr]">
          <div className="rounded-xl bg-ink-50 p-3">
            <p className="mb-2 text-xs text-ink-500">Selos por dia</p>
            <div className="flex h-24 items-end gap-1">
              {DAYS.map((h, n) => <span key={n} className={h === 96 ? "flex-1 rounded-t bg-[#FF7A00]" : "flex-1 rounded-t bg-partner"} style={{ height: `${h}%` }} />)}
            </div>
          </div>
          <div className="space-y-2">
            {ALERTS.map((a) => <p key={a.text} className={`flex items-center gap-2 rounded-xl p-3 text-sm font-medium ${a.tone}`}><a.icon className="h-4 w-4 shrink-0" />{a.text}</p>)}
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-white/80">Painel da loja, com dados de exemplo</p>
    </div>
  );
}
