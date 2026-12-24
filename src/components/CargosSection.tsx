import { Check, Minus } from "lucide-react";
import { canOpen, type AppRole } from "@/lib/access";

const COLS: { role: AppRole; label: string }[] = [{ role: "staff", label: "Atendente" }, { role: "manager", label: "Gerente" }, { role: "restaurant", label: "Dono" }];
// com endereço: segue a mesma regra que abre a tela; sem endereço: só o dono
const TOOLS: [string, string | null][] = [
  ["Dar selos", "/restaurant/qr-venda"],
  ["Validar resgates", "/restaurant/validar"],
  ["Clientes e avisos", "/restaurant/clientes"],
  ["Recompensas e cardápio", "/restaurant/recompensas"],
  ["Campanhas", "/restaurant/campanhas"],
  ["Relatórios e segurança", "/restaurant/relatorios"],
  ["Dados da loja", "/restaurant/configuracoes"],
  ["Pessoas, PIN e cargos", null],
  ["Plano e pagamento", null]
];

/** O que cada cargo pode abrir. O cargo de cada pessoa é escolhido nas listas acima. */
export function CargosSection() {
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="cargos">
      <h2 id="cargos" className="text-lg font-bold">O que cada cargo pode fazer</h2>
      <p className="mt-1 text-sm text-ink-500">Para mudar o cargo de alguém, edite a pessoa nas listas acima.</p>
      <table className="mt-4 w-full text-sm">
        <thead><tr className="text-ink-500"><th className="pb-2 text-left font-semibold">Ferramenta</th>{COLS.map((c) => <th key={c.role} className="w-[22%] pb-2 text-center font-semibold">{c.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-ink-100">
          {TOOLS.map(([label, path]) => (
            <tr key={label}>
              <th scope="row" className="py-3 pr-2 text-left font-medium">{label}</th>
              {COLS.map((c) => {
                const yes = path ? canOpen(c.role, path) : c.role === "restaurant";
                return (
                  <td key={c.role} className="py-3 text-center">
                    {yes ? <Check className="mx-auto h-5 w-5 text-brand-600" aria-hidden /> : <Minus className="mx-auto h-5 w-5 text-ink-300" aria-hidden />}
                    <span className="sr-only">{yes ? "Sim" : "Não"}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
