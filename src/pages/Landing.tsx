import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
  BarChart3, Bell, Cake, Check, ChevronDown, Crown, Flag, Gift, Heart, HeartPulse, MapPin, Megaphone, Menu, MonitorSmartphone,
  PlugZap, QrCode, ShieldCheck, Smile, Store, UserPlus, Users, Wallet, X
} from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { homeFor } from "@/auth/guards";
import { supabase } from "@/lib/supabase";
import { formatPrice, PLAN_FEATURES } from "@/lib/billing";
import { Logo } from "@/components/Logo";
import { FullScreenLoader } from "@/components/ui";
import { StampPlay } from "@/components/landing/StampPlay";
import { PrizeReceipt } from "@/components/landing/PrizeReceipt";
import { PartnerStores } from "@/components/landing/PartnerStores";

type Plan = { id: "essencial" | "pro"; name: string; price_cents: number };

const NAV = [
  ["#como-funciona", "Como funciona"], ["#conta", "Quanto rende"], ["#restaurantes", "Para restaurantes"], ["#planos", "Planos"], ["#duvidas", "Dúvidas"]
];

const FACTS = [
  ["Grátis para o cliente", "Sempre. Quem paga é a loja."],
  ["Nada para baixar", "Abre no navegador do celular."],
  ["Selo na hora", "Leu o QR, apareceu na cartela."],
  ["14 dias de teste para a loja", "Com tudo liberado, sem cartão."]
];

const STEPS = [
  { t: "Leia o QR no caixa", d: "Depois de pagar, o atendente mostra um QR. A câmera do celular já basta." },
  { t: "Os selos caem na hora", d: "Cada loja tem a sua cartela. Você vê quantos faltam e qual é o próximo prêmio." },
  { t: "Troque pelo prêmio", d: "Escolha a recompensa, mostre o código e o atendente confirma na tela dele." }
];

const CLIENT = [
  { icon: MapPin, t: "Lojas perto de você", d: "Procure por distância, tipo de lugar e o que está aberto agora." },
  { icon: Heart, t: "Favoritas", d: "Guarde os lugares de que você gosta e ache cada um em um toque." },
  { icon: Wallet, t: "Cartão no Google Wallet", d: "Deixe a cartela na carteira do celular, quando a loja oferece." },
  { icon: Crown, t: "Níveis", d: "Quem vai mais vira Prata, Ouro ou Diamante e pode ganhar selos extras." },
  { icon: Flag, t: "Desafios", d: "“3 visitas em janeiro valem 5 selos”: metas com prazo que a loja cria." },
  { icon: Cake, t: "Presente de aniversário", d: "Selos de presente no seu dia, nas lojas que participam." }
];

const RULES = [
  ["Cada QR vale uma vez", "Ele expira em minutos. Se passar do tempo, o caixa gera outro."],
  ["Resgate em até 15 minutos", "Só gere o código do prêmio quando já estiver no balcão."],
  ["Os selos são daquela loja", "Unidades da mesma marca dividem a mesma cartela."],
  ["Validade quem decide é a loja", "Se os selos vencerem, você recebe um aviso 7 dias antes."]
];

const PAPER = [
  ["O cliente esqueceu o cartão", "Perde o carimbo e a vontade de juntar", "A cartela está no celular dele"],
  ["Quem parou de vir?", "Não dá para saber", "O painel mostra quem está em risco"],
  ["Carimbo falso", "Qualquer papelaria faz um", "Cada QR vale uma vez e fica registrado"],
  ["Chamar o cliente de volta", "Só se ele passar na porta", "Push, e-mail e WhatsApp para quem aceitou"],
  ["Mudar o prêmio", "Imprimir tudo de novo", "Troca na hora, pelo painel"]
];

const START = [
  ["Cadastre a loja", "Nome, endereço, horário e logo."],
  ["Escolha o prêmio", "Quantos selos ele custa e o que o cliente leva."],
  ["Imprima o kit", "Cartaz e adesivo com o QR, prontos para o balcão."],
  ["Dê o primeiro selo", "No celular, no computador ou no tablet do caixa."]
];

const GROUPS: { title: string; text: string; items: { icon: typeof QrCode; t: string; d: string }[] }[] = [
  {
    title: "No balcão",
    text: "Feito para a fila andar.",
    items: [
      { icon: QrCode, t: "QR de venda", d: "Escolha quantos selos e mostre o QR. Vale uma vez e expira sozinho." },
      { icon: MonitorSmartphone, t: "Modo Caixa", d: "Tela fixa no tablet do balcão para o funcionário dar selos e validar prêmios." },
      { icon: Wallet, t: "Cartão no Google Wallet", d: "O cliente guarda o cartão na carteira do celular; o caixa lê e dá o selo." },
      { icon: Users, t: "Equipe com permissões", d: "Funcionário só opera o caixa. O gerente vê o painel. Você controla tudo." }
    ]
  },
  {
    title: "Para o cliente voltar",
    text: "Automações que trabalham enquanto você atende.",
    items: [
      { icon: HeartPulse, t: "Clientes em risco", d: "Cada cliente tem o próprio ritmo. Avisamos quem passou muito do intervalo de sempre." },
      { icon: Megaphone, t: "Campanhas", d: "Push, e-mail e WhatsApp para o público certo: sumidos, perto do prêmio, frequentes." },
      { icon: Crown, t: "Níveis Ouro e Diamante", d: "Quem vem mais ganha selos extras. O cliente vê o próprio nível no app." },
      { icon: Cake, t: "Aniversário e reativação", d: "Selos de presente no aniversário e um convite para quem sumiu, todo dia, sozinho." },
      { icon: UserPlus, t: "Indicação e desafios", d: "Cliente que traz um amigo ganha bônus. Desafios dão prêmio por visitas no mês." }
    ]
  },
  {
    title: "Para decidir",
    text: "Números do seu negócio, sem planilha.",
    items: [
      { icon: BarChart3, t: "Relatórios", d: "Selos por dia e horário, taxa de retorno, resgates e desempenho por unidade." },
      { icon: Smile, t: "Satisfação (NPS)", d: "O cliente dá uma nota depois da visita. Notas baixas chegam para você responder." },
      { icon: ShieldCheck, t: "Segurança dos selos", d: "Alerta quando alguém dá selos demais, de madrugada ou sempre para o mesmo cliente." },
      { icon: PlugZap, t: "API e webhooks", d: "Ligue ao seu PDV: gere o QR no cupom e receba cada selo no seu sistema." }
    ]
  }
];

const FAQ: { id: string; label: string; items: [string, string][] }[] = [
  {
    id: "cliente", label: "Sou cliente", items: [
      ["Preciso baixar um aplicativo?", "Não. O Stamply abre no navegador do celular e pode ser instalado na tela inicial em um toque. A câmera do aparelho já lê o QR."],
      ["Quanto custa?", "Nada. Para o cliente o Stamply é sempre grátis."],
      ["E se o QR expirar antes de eu ler?", "Peça para o caixa gerar outro. Você não perde os selos que já tem."],
      ["Posso usar os selos de uma loja em outra?", "Não. Cada loja tem a própria cartela. A exceção são as unidades da mesma marca, que dividem a mesma."],
      ["Vou receber propaganda?", "Só se você aceitar. Pelo perfil dá para mudar de ideia, baixar os seus dados ou excluir a conta."]
    ]
  },
  {
    id: "loja", label: "Tenho uma loja", items: [
      ["Quanto tempo leva para começar?", "Uns 10 minutos: cadastre a loja, defina a recompensa e imprima o kit de balcão com o QR. Você já pode dar o primeiro selo."],
      ["Como funciona o teste grátis?", "São 14 dias com todos os recursos do plano Pro, sem cartão. No fim, escolha um plano para continuar. Os selos dos clientes não se perdem."],
      ["Preciso de algum equipamento?", "Não. Serve o celular, o computador ou o tablet que você já tem no balcão."],
      ["Meus funcionários veem os números da loja?", "Não. O funcionário só usa as telas do caixa. O gerente vê o painel."],
      ["Tenho mais de uma loja. Serve?", "Sim, no plano Pro. As unidades da mesma marca dividem a cartela, e cada uma tem o seu relatório."],
      ["Os dados dos clientes estão protegidos?", "Seguimos a LGPD: o cliente só recebe ofertas se aceitar, pode baixar os próprios dados e excluir a conta."]
    ]
  }
];

/** Desenho de cada passo, com as peças reais do app: QR, selos e código do prêmio. */
function StepArt({ n }: { n: number }) {
  return (
    <div className="grid h-44 place-items-center rounded-3xl bg-brand-500" aria-hidden>
      {n === 0 && <div className="rounded-2xl bg-white p-4"><QrCode className="h-20 w-20 text-navy" strokeWidth={1.6} /></div>}
      {n === 1 && (
        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} className={i < 6 ? "grid h-9 w-9 place-items-center rounded-full bg-brand-500" : "h-9 w-9 rounded-full border-2 border-dashed border-ink-200"}>
              {i < 6 && <Check className="h-5 w-5 text-navy" strokeWidth={3} />}
            </span>
          ))}
        </div>
      )}
      {n === 2 && (
        <div className="coupon-edge bg-white px-8 py-6 text-center">
          <Gift className="mx-auto h-9 w-9 text-brand-600" />
          <p className="mt-2 font-display text-2xl font-extrabold tracking-[.12em]">K7P 2XM</p>
        </div>
      )}
    </div>
  );
}

/** Vitrine do painel do parceiro (dados de exemplo). */
function PanelPreview() {
  return (
    <div className="rounded-xl border border-white/10 bg-[#141B2E] p-4 text-sm shadow-2xl sm:p-5" aria-hidden>
      <div className="mb-4 flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-red-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        <span className="ml-2 text-xs text-ink-400">Painel da loja, com dados de exemplo</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[["Selos hoje", "128", "+12%"], ["Clientes ativos", "1.240", "+4%"], ["NPS", "62", "Muito bom"]].map(([l, v, s]) => (
          <div key={l} className="rounded-lg bg-white/[.04] p-3">
            <p className="text-[11px] text-ink-400">{l}</p>
            <p className="mt-1 font-display text-2xl font-bold text-white">{v}</p>
            <p className="text-[11px] text-emerald-400">{s}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1.3fr_1fr]">
        <div className="rounded-lg bg-white/[.04] p-3">
          <p className="mb-2 text-[11px] text-ink-400">Selos por dia</p>
          <div className="flex h-20 items-end gap-1">
            {[30, 45, 38, 60, 52, 75, 68, 90, 72, 84, 96, 80, 88, 70].map((h, n) => (
              <span key={n} className="flex-1 rounded-t-sm bg-[#818CF8]" style={{ height: `${h}%`, opacity: 0.45 + n / 26 }} />
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-lg bg-amber-400/10 p-2.5 text-amber-200"><HeartPulse className="h-4 w-4 shrink-0" /><span className="text-xs">18 clientes em risco</span></div>
          <div className="flex items-center gap-2 rounded-lg bg-red-400/10 p-2.5 text-red-200"><ShieldCheck className="h-4 w-4 shrink-0" /><span className="text-xs">1 alerta de segurança</span></div>
          <div className="flex items-center gap-2 rounded-lg bg-emerald-400/10 p-2.5 text-emerald-200"><Bell className="h-4 w-4 shrink-0" /><span className="text-xs">Campanha enviada a 312</span></div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const { user, role, loading } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [menu, setMenu] = useState(false);
  const [who, setWho] = useState("cliente");

  useEffect(() => {
    supabase.from("plans").select("id, name, price_cents").order("price_cents").then(({ data }) => setPlans((data ?? []) as Plan[]), () => undefined);
  }, []);

  if (loading) return <FullScreenLoader />;
  if (user && role) return <Navigate to={homeFor(role)} replace />;

  return (
    <div className="min-h-[100svh] bg-white text-navy">
      {/* ---------- Topo: o mundo do cliente ---------- */}
      <div className="relative overflow-hidden bg-brand-500">
        <div className="bg-dots-head absolute inset-0 opacity-70" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 safe-t">
          <header className="flex h-20 items-center justify-between gap-4">
            <Link to="/" aria-label="Stamply, início"><Logo className="text-navy" /></Link>
            <nav aria-label="Seções" className="hidden items-center gap-1 text-sm font-semibold text-navy lg:flex">
              {NAV.map(([href, label]) => <a key={href} href={href} className="rounded-lg px-3 py-2 hover:bg-white/30">{label}</a>)}
            </nav>
            <div className="flex items-center gap-2">
              <Link to="/login" className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold text-navy hover:bg-white/30">Entrar</Link>
              <Link to="/restaurant/login" aria-label="Sou restaurante" className="flex min-h-[44px] items-center gap-2 rounded-xl bg-navy px-3 text-sm font-semibold text-white hover:bg-navy/90 sm:px-4">
                <Store className="h-4 w-4" /> <span className="hidden sm:inline">Sou restaurante</span>
              </Link>
              <button type="button" aria-expanded={menu} aria-controls="menu-secoes" aria-label={menu ? "Fechar menu" : "Abrir menu"} onClick={() => setMenu(!menu)}
                className="grid h-11 w-11 place-items-center rounded-xl text-navy hover:bg-white/30 lg:hidden">
                {menu ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </header>
          {menu && (
            <nav id="menu-secoes" aria-label="Seções" className="mb-4 grid rounded-2xl bg-white p-2 font-semibold text-navy lg:hidden">
              {NAV.map(([href, label]) => <a key={href} href={href} onClick={() => setMenu(false)} className="flex min-h-[48px] items-center rounded-xl px-4 hover:bg-ink-50">{label}</a>)}
            </nav>
          )}

          <div className="grid items-center gap-12 pb-16 pt-6 lg:grid-cols-[1.15fr_1fr] lg:pb-20 lg:pt-10">
            <div>
              <h1 className="font-display text-[44px] font-extrabold leading-[.98] tracking-[-.03em] text-navy sm:text-[64px] lg:text-[76px]">
                O cartão fidelidade que mora no celular.
              </h1>
              <p className="mt-6 max-w-[36ch] text-lg text-navy sm:text-xl">
                Junte selos nos cafés, padarias e restaurantes do seu bairro e troque por prêmios. Grátis e sem baixar nada.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link to="/cadastro" className="inline-flex min-h-[56px] items-center rounded-2xl bg-navy px-7 text-lg font-semibold text-white hover:bg-navy/90">
                  Criar conta grátis
                </Link>
                <Link to="/restaurant/cadastro" className="inline-flex min-h-[56px] items-center rounded-2xl border-2 border-navy/25 px-7 text-lg font-semibold text-navy hover:bg-white/20">
                  Cadastrar meu restaurante
                </Link>
              </div>
            </div>
            <StampPlay />
          </div>
        </div>
      </div>

      {/* ---------- O essencial, em uma faixa ---------- */}
      <div className="border-b-2 border-dashed border-ink-200">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-6 px-5 py-9 lg:grid-cols-4 lg:gap-x-8">
          {FACTS.map(([t, d]) => (
            <li key={t}><p className="font-display text-xl font-bold">{t}</p><p className="mt-0.5 text-ink-500">{d}</p></li>
          ))}
        </ul>
      </div>

      {/* ---------- Como funciona (cliente) ---------- */}
      <section id="como-funciona" aria-labelledby="cf-t" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:py-24">
        <h2 id="cf-t" className="max-w-[18ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Três passos entre o café e o prêmio</h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s.t}>
              <StepArt n={i} />
              <h3 className="mt-5 text-2xl font-bold">{i + 1}. {s.t}</h3>
              <p className="mt-2 max-w-[38ch] text-lg text-ink-500">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      <PartnerStores />
      <PrizeReceipt />

      {/* ---------- O que o cliente tem no app ---------- */}
      <section aria-labelledby="ap-t" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <div className="grid gap-14 lg:grid-cols-[1.5fr_1fr] lg:gap-20">
          <div>
            <h2 id="ap-t" className="max-w-[16ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Mais do que uma cartela</h2>
            <ul className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2">
              {CLIENT.map((c) => (
                <li key={c.t}>
                  <c.icon className="h-7 w-7 text-brand-600" aria-hidden />
                  <h3 className="mt-3 text-xl font-bold">{c.t}</h3>
                  <p className="mt-1 text-ink-500">{c.d}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="self-start rounded-3xl bg-navy p-8 text-white">
            <h2 className="text-2xl font-bold text-white">As regras, sem letra miúda</h2>
            <dl className="mt-6 space-y-5">
              {RULES.map(([t, d]) => (
                <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-0.5 text-ink-200">{d}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ---------- Para restaurantes: o mundo do parceiro ---------- */}
      <section id="restaurantes" aria-labelledby="rs-t" className="scroll-mt-6 bg-ink-950 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:py-24 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 id="rs-t" className="max-w-[16ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] text-white sm:text-5xl">Para a loja: saiba quem volta e quem sumiu</h2>
            <p className="mt-5 max-w-[46ch] text-lg text-ink-300">
              O programa de fidelidade, o caixa e os números da loja no mesmo lugar. Você vê quem está sumindo antes de perder o cliente.
            </p>
            <Link to="/restaurant/cadastro" className="mt-8 inline-flex min-h-[54px] items-center rounded-xl bg-[#6366F1] px-6 text-lg font-semibold text-white hover:bg-[#4F46E5]">
              Testar 14 dias grátis
            </Link>
          </div>
          <PanelPreview />
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-20">
          <h3 className="font-display text-3xl font-extrabold text-white">O cartão de papel e o Stamply</h3>
          <table className="mt-6 block w-full text-left sm:table">
            <thead className="sr-only sm:not-sr-only"><tr className="text-ink-300"><th scope="col" className="w-[28%] pb-3 font-semibold">No balcão</th><th scope="col" className="w-[36%] pb-3 font-semibold">Cartão de papel</th><th scope="col" className="pb-3 font-semibold text-white">Stamply</th></tr></thead>
            <tbody className="block sm:table-row-group">
              {PAPER.map(([q, paper, ours]) => (
                <tr key={q} className="block border-t border-white/10 py-4 sm:table-row sm:py-0">
                  <th scope="row" className="block pb-2 text-lg font-semibold text-white sm:table-cell sm:py-4 sm:pr-6 sm:text-base">{q}</th>
                  <td className="block text-ink-300 sm:table-cell sm:py-4 sm:pr-6"><X className="mr-2 inline h-4 w-4 text-red-300" aria-hidden />{paper}</td>
                  <td className="mt-1 block text-white sm:mt-0 sm:table-cell sm:py-4"><Check className="mr-2 inline h-4 w-4 text-emerald-400" aria-hidden />{ours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mx-auto max-w-6xl px-5 pb-20 sm:pb-24">
          {GROUPS.map((g) => (
            <div key={g.title} className="grid gap-6 border-t border-white/10 py-10 lg:grid-cols-[260px_1fr]">
              <div>
                <h3 className="text-2xl font-bold text-white">{g.title}</h3>
                <p className="mt-1 text-ink-300">{g.text}</p>
              </div>
              <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
                {g.items.map((it) => (
                  <li key={it.t} className="flex gap-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#6366F1]/15 text-[#A5B4FC]"><it.icon className="h-5 w-5" aria-hidden /></span>
                    <div>
                      <p className="font-semibold text-white">{it.t}</p>
                      <p className="mt-0.5 text-sm text-ink-300">{it.d}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="border-t border-white/10 pt-12">
            <h3 className="font-display text-3xl font-extrabold text-white">No ar em uns 10 minutos</h3>
            <ol className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {START.map(([t, d], i) => (
                <li key={t}><p className="text-xl font-bold text-white">{i + 1}. {t}</p><p className="mt-1 text-ink-300">{d}</p></li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------- Planos ---------- */}
      <section id="planos" aria-labelledby="pl-t" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:py-24">
        <h2 id="pl-t" className="font-display text-4xl font-extrabold tracking-[-.02em] sm:text-5xl">Planos para a loja</h2>
        <p className="mt-3 max-w-[52ch] text-lg text-ink-500">Para o cliente o Stamply é sempre grátis. A loja testa 14 dias com tudo liberado e depois escolhe.</p>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {(plans.length ? plans : [{ id: "essencial", name: "Essencial", price_cents: 0 }, { id: "pro", name: "Pro", price_cents: 0 }] as Plan[]).map((p) => {
            const pro = p.id === "pro";
            return (
              <div key={p.id} className={pro ? "rounded-3xl bg-navy p-8 text-white" : "rounded-3xl border-2 border-ink-100 p-8"}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className={pro ? "text-2xl font-bold text-white" : "text-2xl font-bold"}>{p.name}</h3>
                  {pro && <span className="rounded-full bg-brand-500 px-3 py-1 text-xs font-bold text-navy">Mais completo</span>}
                </div>
                <p className="mt-4 font-display text-5xl font-extrabold tracking-[-.02em]">
                  {p.price_cents ? formatPrice(p.price_cents) : "…"}<span className={pro ? "text-lg font-semibold text-white/60" : "text-lg font-semibold text-ink-400"}>/mês</span>
                </p>
                <ul className="mt-6 space-y-3">
                  {PLAN_FEATURES[p.id].map((f) => (
                    <li key={f} className="flex gap-3"><Check className={pro ? "h-5 w-5 shrink-0 text-brand-400" : "h-5 w-5 shrink-0 text-brand-600"} aria-hidden />{f}</li>
                  ))}
                </ul>
                <Link to="/restaurant/cadastro" className={pro
                  ? "mt-8 flex min-h-[52px] items-center justify-center rounded-2xl bg-brand-500 font-semibold text-navy hover:bg-brand-400"
                  : "mt-8 flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-navy font-semibold hover:bg-ink-50"}>
                  Começar o teste grátis
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------- Dúvidas ---------- */}
      <section id="duvidas" aria-labelledby="dv-t" className="scroll-mt-6 bg-ink-50">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:py-24 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 id="dv-t" className="font-display text-4xl font-extrabold tracking-[-.02em] sm:text-5xl">Dúvidas comuns</h2>
            <p className="mt-3 text-ink-500">Não achou a resposta? Veja a <Link to="/ajuda" className="font-semibold text-brand-700 underline">central de ajuda</Link>.</p>
          </div>
          <div>
            <div role="group" aria-label="Dúvidas de quem?" className="mb-5 inline-flex rounded-2xl bg-white p-1">
              {FAQ.map((g) => (
                <button key={g.id} type="button" aria-pressed={who === g.id} onClick={() => setWho(g.id)}
                  className={who === g.id ? "min-h-[44px] rounded-xl bg-navy px-5 font-semibold text-white" : "min-h-[44px] rounded-xl px-5 font-semibold hover:bg-ink-50"}>{g.label}</button>
              ))}
            </div>
            <div className="divide-y divide-ink-100 rounded-2xl bg-white px-6">
              {FAQ.find((g) => g.id === who)!.items.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {q}<ChevronDown className="h-5 w-5 shrink-0 text-brand-700 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="mt-3 max-w-[62ch] text-ink-500">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Fechamento ---------- */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl bg-brand-500 p-8 sm:p-10">
            <h2 className="font-display text-3xl font-extrabold text-navy">Junte selos hoje</h2>
            <p className="mt-2 max-w-[36ch] text-navy">Crie a conta e leia o QR na próxima compra numa loja parceira.</p>
            <Link to="/cadastro" className="mt-6 inline-flex min-h-[52px] items-center rounded-2xl bg-navy px-6 font-semibold text-white hover:bg-navy/90">Criar conta grátis</Link>
          </div>
          <div className="rounded-3xl bg-ink-950 p-8 sm:p-10">
            <h2 className="font-display text-3xl font-extrabold text-white">Tem uma loja?</h2>
            <p className="mt-2 max-w-[36ch] text-ink-300">Em 10 minutos o seu programa de fidelidade está no balcão.</p>
            <Link to="/restaurant/cadastro" className="mt-6 inline-flex min-h-[52px] items-center rounded-xl bg-[#6366F1] px-6 font-semibold text-white hover:bg-[#4F46E5]">Cadastrar restaurante</Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-ink-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-ink-500">
          <Logo className="text-lg" />
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-2">
            <a href="#como-funciona" className="hover:text-navy">Como funciona</a>
            <a href="#planos" className="hover:text-navy">Planos</a>
            <Link to="/ajuda" className="hover:text-navy">Ajuda</Link>
            <Link to="/status" className="hover:text-navy">Status da plataforma</Link>
            <Link to="/termos" className="hover:text-navy">Termos de uso</Link>
            <Link to="/privacidade" className="hover:text-navy">Privacidade</Link>
          </nav>
          <p>© {new Date().getFullYear()} Stamply</p>
        </div>
      </footer>
    </div>
  );
}
