import { Link } from "react-router-dom";
import { Cake, Check, Crown, Flag, Gift, Heart, MapPin, QrCode, Wallet } from "lucide-react";
import { SignedOutOnly } from "@/auth/guards";
import { PartnerStores } from "@/components/landing/PartnerStores";
import { PrizeReceipt } from "@/components/landing/PrizeReceipt";
import { StampPlay } from "@/components/landing/StampPlay";
import { FaqSection } from "@/components/site/FaqSection";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader, type NavItem } from "@/components/site/SiteHeader";
import { SITES } from "@/lib/site";
import { cn } from "@/lib/format";

const site = SITES.customer;

const NAV: NavItem[] = [["#como-funciona", "Como funciona"], ["#conta", "Quanto rende"], ["#duvidas", "Dúvidas"]];

const FACTS = [
  ["Grátis", "Sempre. Sem mensalidade e sem taxa."],
  ["Nada para baixar", "Abre no navegador do celular."],
  ["Selo na hora", "Leu o QR, apareceu na cartela."],
  ["Tudo em um lugar", "Uma cartela para cada loja, sem papel."]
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

const FAQ: [string, string][] = [
  ["Preciso baixar um aplicativo?", "Não. O Stamply abre no navegador do celular e pode ser instalado na tela inicial em um toque. A câmera do aparelho já lê o QR."],
  ["Quanto custa?", "Nada. Para o cliente o Stamply é sempre grátis."],
  ["E se o QR expirar antes de eu ler?", "Peça para o caixa gerar outro. Você não perde os selos que já tem."],
  ["Posso usar os selos de uma loja em outra?", "Não. Cada loja tem a própria cartela. A exceção são as unidades da mesma marca, que dividem a mesma."],
  ["Vou receber propaganda?", "Só se você aceitar. Pelo perfil dá para mudar de ideia, baixar os seus dados ou excluir a conta."]
];

/** Desenho de cada passo, com as peças reais do app: QR, selos e código do prêmio. */
function StepArt({ n }: { n: number }) {
  return (
    <div className={cn("grid h-44 place-items-center rounded-3xl", ["bg-brand-500", "bg-navy", "bg-brand-200"][n])} aria-hidden>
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

/** Site do cliente (/). Tudo sobre a loja mora em /parceiros; aqui só há o link do rodapé. */
export default function Landing() {
  return (
    <SignedOutOnly>
    <div className="min-h-[100svh] bg-white text-navy">
      <div className="relative overflow-hidden bg-brand-500">
        <div className="bg-dots-head absolute inset-0 opacity-70" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 safe-t">
          <SiteHeader home={site.home} nav={NAV} actions={
            <>
              <Link to={site.login} className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold hover:bg-white/30">Entrar</Link>
              <Link to={site.signup} className="hidden min-h-[44px] items-center rounded-xl bg-navy px-4 text-sm font-semibold text-white hover:bg-navy/90 sm:flex">Criar conta</Link>
            </>
          } />
          <div className="grid items-center gap-12 pb-16 pt-6 lg:grid-cols-[1.15fr_1fr] lg:pb-20 lg:pt-10">
            <div>
              <h1 className="font-display text-[44px] font-extrabold leading-[.98] tracking-[-.03em] text-navy sm:text-[64px] lg:text-[76px]">
                O cartão fidelidade que mora no celular.
              </h1>
              <p className="mt-6 max-w-[36ch] text-lg text-navy sm:text-xl">
                Junte selos nos cafés, padarias e restaurantes do seu bairro e troque por prêmios. Grátis e sem baixar nada.
              </p>
              <Link to={site.signup} className="mt-9 inline-flex min-h-[56px] items-center rounded-2xl bg-navy px-7 text-lg font-semibold text-white hover:bg-navy/90">Criar conta grátis</Link>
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

      <FaqSection items={FAQ} helpPath={site.help} />

      <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-brand-500 p-8 sm:p-12">
          <div>
            <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Junte selos hoje</h2>
            <p className="mt-2 max-w-[40ch] text-lg">Crie a conta e leia o QR na próxima compra numa loja parceira.</p>
          </div>
          <Link to={site.signup} className="inline-flex min-h-[56px] items-center rounded-2xl bg-navy px-7 text-lg font-semibold text-white hover:bg-navy/90">Criar conta grátis</Link>
        </div>
      </section>
      <SiteFooter audience="customer" />
    </div>
    </SignedOutOnly>
  );
}
