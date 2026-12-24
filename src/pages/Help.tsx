import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, Mail, MessageCircle, Search } from "lucide-react";
import { Logo } from "@/components/Logo";
import { SUPPORT_EMAIL, supportWhatsApp } from "@/lib/config";
import { cn } from "@/lib/format";

type Faq = { q: string; a: string };

export const FAQ: Record<"cliente" | "loja", Faq[]> = {
  cliente: [
    { q: "Como ganho selos?", a: "Depois de pagar, peça o QR da venda no caixa e leia pelo botão Escanear do app. Os selos aparecem na hora em Meus selos." },
    { q: "O QR deu \"expirado\" ou \"já usado\". E agora?", a: "Cada QR de venda vale alguns minutos e só uma vez. Peça para o caixa gerar outro: os selos não se perdem." },
    { q: "Como troco por um prêmio?", a: "Na página da loja, toque no prêmio liberado e gere o QR do resgate. Mostre no caixa em até 15 minutos." },
    { q: "Meus selos vencem?", a: "Depende da loja. Se ela usar validade, você recebe um aviso 7 dias antes, e qualquer visita renova o prazo." },
    { q: "Posso usar selos de uma loja em outra?", a: "Não. Cada loja tem o próprio cartão. Lojas da mesma marca, com várias unidades, dividem o mesmo cartão." },
    { q: "Como guardo o cartão no celular?", a: "Na página da loja, toque em \"Mostrar meu cartão\" e em \"Adicionar ao Google Wallet\" (quando a loja oferece). O caixa lê o QR do app ou da carteira." },
    { q: "Alguém copiou o QR do meu cartão. E agora?", a: "Na página da loja, toque em \"Mostrar meu cartão\" e em \"Trocar código\". O antigo para de valer na hora e seus selos continuam os mesmos." },
    { q: "Como apago minha conta ou baixo meus dados?", a: "No Perfil, em \"Privacidade e meus dados\". A exclusão é definitiva." }
  ],
  loja: [
    { q: "Como dou selos para um cliente?", a: "Em QR de venda (ou no Modo Caixa), escolha quantos selos e mostre o QR para o cliente ler. A tela avisa quando ele leu." },
    { q: "Como confirmo um prêmio?", a: "Em Validar resgate, leia o QR do cliente com a câmera ou digite o código. O desconto dos selos acontece uma única vez." },
    { q: "Qual tela uso no tablet do balcão?", a: "O Modo Caixa: botões grandes para dar selos e validar, relógio e selos do dia. No teclado, S abre Dar selos e V abre Validar." },
    { q: "Como coloco funcionários?", a: "Em Configurações → Equipe. Funcionário só vê as telas do caixa; gerente vê o painel todo." },
    { q: "Posso fazer os selos vencerem?", a: "Sim, em Recompensas → Validade dos selos. O padrão é nunca vencer." },
    { q: "Como divulgo o programa?", a: "Em Kit de divulgação há cartazes e adesivos prontos para imprimir com o QR da loja." },
    { q: "Como funciona a cobrança?", a: "Você começa com teste grátis. Em Plano, escolha Essencial ou Pro; os clientes nunca perdem selos se o plano vencer." }
  ]
};

export default function Help() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"cliente" | "loja">(params.get("para") === "loja" ? "loja" : "cliente");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return FAQ[tab].filter((f) => !t || `${f.q} ${f.a}`.toLowerCase().includes(t));
  }, [tab, q]);
  const wa = supportWhatsApp(tab === "loja" ? "Olá! Preciso de ajuda com o painel da minha loja no Stamply." : "Olá! Preciso de ajuda com o app Stamply.");

  return (
    <div className="min-h-[100svh] bg-canvas">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur safe-t">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <button onClick={() => (history.length > 1 ? nav(-1) : nav("/"))} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-subtle" aria-label="Voltar">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <Link to="/"><Logo className="text-lg" /></Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-8">
        <h1 className="text-3xl font-bold">Central de ajuda</h1>
        <div className="mt-5 inline-flex rounded-2xl bg-subtle p-1" role="tablist">
          {([["cliente", "Sou cliente"], ["loja", "Tenho uma loja"]] as const).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => { setTab(v); setOpen(null); }}
              className={cn("min-h-[40px] rounded-xl px-4 text-sm font-semibold", tab === v ? "bg-surface shadow-sm" : "text-muted")}>{l}</button>
          ))}
        </div>
        <label className="relative mt-4 block">
          <span className="sr-only">Buscar na ajuda</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input className="input pl-11" placeholder="Buscar dúvida" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>

        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {list.length === 0 && <li className="p-5 text-muted">Nada encontrado. Fale com a gente abaixo.</li>}
          {list.map((f) => (
            <li key={f.q}>
              <button onClick={() => setOpen(open === f.q ? null : f.q)} aria-expanded={open === f.q}
                className="flex min-h-[56px] w-full items-center gap-3 px-5 text-left font-semibold">
                <span className="flex-1">{f.q}</span>
                <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted transition-transform", open === f.q && "rotate-180")} />
              </button>
              {open === f.q && <p className="px-5 pb-5 text-muted">{f.a}</p>}
            </li>
          ))}
        </ul>

        <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-lg font-bold">Não achou?</h2>
          <p className="mt-1 text-sm text-muted">Fale com o suporte do Stamply.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-emerald-600 px-5 font-semibold text-white">
                <MessageCircle className="h-5 w-5" /> WhatsApp
              </a>
            )}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-line px-5 font-semibold">
              <Mail className="h-5 w-5" /> {SUPPORT_EMAIL}
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}
