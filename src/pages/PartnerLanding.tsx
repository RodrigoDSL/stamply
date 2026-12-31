import { Link } from "react-router-dom";
import {
  BarChart3, Cake, Check, Crown, HeartPulse, Megaphone, MonitorSmartphone, PlugZap, QrCode, ShieldCheck, Smile, UserPlus, Users, Wallet, X
} from "lucide-react";
import { SignedOutOnly } from "@/auth/guards";
import { HeroScene, ProductScenes } from "@/components/landing/ProductScenes";
import { PaybackCalc } from "@/components/landing/PaybackCalc";
import { WhatsAppLink } from "@/components/landing/WhatsAppLink";
import { PartnerPlans } from "@/components/landing/PartnerPlans";
import { FaqSection } from "@/components/site/FaqSection";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader, type NavItem } from "@/components/site/SiteHeader";
import { Awning } from "@/components/site/Storefront";
import { SITES } from "@/lib/site";
import { usePlans } from "@/lib/usePlans";

const site = SITES.partner;

const NAV: NavItem[] = [["#por-dentro", "Por dentro"], ["#recursos", "Recursos"], ["#conta", "Quanto custa"], ["#planos", "Planos"], ["#duvidas", "Dúvidas"]];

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

const FAQ: [string, string][] = [
  ["Quanto tempo leva para começar?", "Uns 10 minutos: cadastre a loja, defina a recompensa e imprima o kit de balcão com o QR. Você já pode dar o primeiro selo."],
  ["Como funciona o teste grátis?", "São 14 dias com todos os recursos do plano Pro, sem cartão. No fim, escolha um plano para continuar. Os selos dos clientes não se perdem."],
  ["Preciso de algum equipamento?", "Não. Serve o celular, o computador ou o tablet que você já tem no balcão."],
  ["Meus funcionários veem os números da loja?", "Não. O funcionário só usa as telas do caixa. O gerente vê o painel."],
  ["O restaurante tem um login só?", "Não. O dono, o gerente e cada atendente entram com o próprio e-mail e senha. No tablet do balcão, a equipe pode usar só o nome e um PIN de 4 números."],
  ["Tenho mais de uma loja. Serve?", "Sim, no plano Pro. As unidades da mesma marca dividem a cartela, e cada uma tem o seu relatório."],
  ["Os dados dos clientes estão protegidos?", "Seguimos a LGPD: o cliente só recebe ofertas se aceitar, pode baixar os próprios dados e excluir a conta."]
];

/** Página inicial (/): vende o Stamply para o restaurante. O consumidor tem o site dele em /clientes. */
export default function PartnerLanding() {
  const plans = usePlans();
  return (
    <SignedOutOnly>
      <div className="min-h-[100svh] bg-white text-navy">
        <div className="bg-ink-950">
          <div className="mx-auto max-w-6xl px-5 safe-t">
            <SiteHeader home={site.home} nav={NAV} menuOnly={[[SITES.customer.home, "Sou cliente"]]} onDark actions={
              <>
                <Link to={SITES.customer.home} className="hidden min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold text-white/85 hover:bg-white/10 md:flex">Sou cliente</Link>
                <Link to={site.login} className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold hover:bg-white/10">Entrar</Link>
                <Link to={site.signup} className="hidden min-h-[44px] items-center rounded-xl bg-brand-500 px-4 text-sm font-semibold text-navy hover:bg-brand-400 sm:flex">Cadastrar loja</Link>
              </>
            } />
          </div>
        </div>

        <main>
          <div className="overflow-hidden bg-navy">
            <Awning />
            <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 lg:grid-cols-[1fr_1.2fr] lg:pb-24 lg:pt-16">
              <div>
                <h1 className="font-display text-[42px] font-extrabold leading-[1] tracking-[-.03em] text-white sm:text-[58px] lg:text-[64px]">Faça o cliente voltar ao seu restaurante.</h1>
                <p className="mt-6 max-w-[42ch] text-lg text-white/90 sm:text-xl">Troque o cartão de papel por selos no celular. O cliente junta e ganha prêmio, e você vê quem volta e quem sumiu.</p>
                <div className="mt-9 flex flex-wrap gap-3">
                  <Link to={site.signup} className="inline-flex min-h-[56px] items-center justify-center rounded-xl bg-brand-500 px-7 text-lg font-semibold text-navy hover:bg-brand-400">Testar 14 dias grátis</Link>
                  <WhatsAppLink className="border-2 border-white/40 text-white hover:bg-white/10" />
                </div>
                <p className="mt-3 text-white/80">Sem cartão de crédito e sem equipamento novo.</p>
              </div>
              <HeroScene />
            </div>
          </div>

          <ProductScenes />

          <section aria-labelledby="pp-t" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
            <h2 id="pp-t" className="max-w-[20ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">O que muda sem o cartão de papel</h2>
        <table className="mt-10 block w-full text-left sm:table">
          <thead className="sr-only sm:not-sr-only"><tr className="text-ink-500"><th scope="col" className="w-[28%] pb-3 font-semibold">No balcão</th><th scope="col" className="w-[36%] pb-3 font-semibold">Cartão de papel</th><th scope="col" className="pb-3 font-semibold text-navy">Stamply</th></tr></thead>
          <tbody className="block sm:table-row-group">
            {PAPER.map(([q, paper, ours]) => (
              <tr key={q} className="block border-t border-ink-100 py-4 sm:table-row sm:py-0">
                <th scope="row" className="block pb-2 text-lg font-semibold text-navy sm:table-cell sm:py-4 sm:pr-6 sm:text-base">{q}</th>
                <td className="block text-ink-500 sm:table-cell sm:py-4 sm:pr-6"><X className="mr-2 inline h-4 w-4 text-ink-400" aria-hidden />{paper}</td>
                <td className="mt-1 block text-navy sm:mt-0 sm:table-cell sm:py-4"><Check className="mr-2 inline h-4 w-4 text-brand-700" aria-hidden />{ours}</td>
              </tr>
            ))}
          </tbody>
        </table>
          </section>

          <section id="recursos" aria-labelledby="rc-t" className="scroll-mt-6 bg-brand-50">
            <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
              <h2 id="rc-t" className="max-w-[18ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Do balcão ao relatório</h2>
              <div className="mt-8">
                {GROUPS.map((g) => (
                  <div key={g.title} className="grid gap-6 border-t border-navy/15 py-10 last:pb-0 lg:grid-cols-[260px_1fr]">
                    <div>
                      <h3 className="text-2xl font-bold">{g.title}</h3>
                      <p className="mt-1 text-ink-500">{g.text}</p>
                    </div>
                    <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
                      {g.items.map((it) => (
                        <li key={it.t} className="flex gap-4">
                          <it.icon className="mt-0.5 h-6 w-6 shrink-0 text-brand-700" aria-hidden />
                          <div>
                            <p className="font-semibold">{it.t}</p>
                            <p className="mt-0.5 text-ink-500">{it.d}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section id="comecar" aria-labelledby="cm-t" className="scroll-mt-6 bg-navy text-white">
            <div className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
              <h2 id="cm-t" className="font-display text-4xl font-extrabold tracking-[-.02em] text-white sm:text-5xl">No ar em uns 10 minutos</h2>
              <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {START.map(([t, d], i) => (
                  <li key={t}><p className="font-display text-2xl font-bold">{i + 1}. {t}</p><p className="mt-1.5">{d}</p></li>
                ))}
              </ol>
            </div>
          </section>

          <PaybackCalc plans={plans} />
          <PartnerPlans plans={plans} />
          <FaqSection items={FAQ} helpPath={site.help} />

          <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
            <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-navy p-8 sm:p-12">
              <h2 className="max-w-[18ch] font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl">Coloque a sua loja no bolso dos clientes</h2>
              <div className="flex flex-wrap gap-3">
                <Link to={site.signup} className="inline-flex min-h-[56px] items-center justify-center rounded-xl bg-brand-500 px-7 text-lg font-semibold text-navy hover:bg-brand-400">Cadastrar meu restaurante</Link>
                <WhatsAppLink className="border-2 border-white/40 text-white hover:bg-white/10">Tirar dúvidas no WhatsApp</WhatsAppLink>
              </div>
            </div>
          </section>
        </main>
        <SiteFooter audience="partner" />
      </div>
    </SignedOutOnly>
  );
}
