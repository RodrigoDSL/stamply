import { cn } from "@/lib/format";

/** Telas do app de verdade com dados de exemplo; refaça com scripts/fotos-do-site.mjs. */
const SHOTS = {
  painel: { src: "/site/painel.webp", w: 1600, h: 1175, alt: "Painel da loja com clientes ativos, selos emitidos, resgates e taxa de retorno" },
  caixa: { src: "/site/caixa.webp", w: 1280, h: 775, alt: "Modo Caixa no tablet, com os botões Dar selos e Validar resgate" },
  cliente: { src: "/site/cliente.webp", w: 780, h: 1688, alt: "App do cliente no celular, com os selos de cada loja e um prêmio pronto para usar" }
} as const;

export function Device({ shot, className, eager = false }: { shot: keyof typeof SHOTS; className?: string; eager?: boolean }) {
  const s = SHOTS[shot];
  return (
    <div className={cn("overflow-hidden border-ink-950 bg-ink-950 shadow-[0_28px_56px_-20px_rgba(13,19,34,.75)]", shot === "cliente" ? "rounded-[30px] border-[7px]" : "rounded-[18px] border-[8px]", className)}>
      <img src={s.src} width={s.w} height={s.h} alt={s.alt} loading={eager ? "eager" : "lazy"} className={cn("block h-auto w-full", shot === "cliente" ? "rounded-[22px]" : "rounded-[10px]")} />
    </div>
  );
}

/** Topo do site: o painel do dono e, na frente, o celular do cliente. */
export function HeroScene() {
  return (
    <div>
      <div className="relative pb-10 pr-[12%] sm:pb-14">
        <Device shot="painel" eager />
        <Device shot="cliente" eager className="absolute bottom-0 right-0 w-[29%]" />
      </div>
      <p className="mt-4 text-center text-sm text-white/80">Telas do Stamply com dados de exemplo</p>
    </div>
  );
}

const SCENES = [
  { shot: "caixa", t: "No caixa, dois botões", d: "Depois do pagamento, o atendente toca em Dar selos e mostra o QR. Para entregar o prêmio, toca em Validar resgate. Ninguém precisa abrir o resto do painel." },
  { shot: "cliente", t: "No celular do cliente, a cartela", d: "Ele vê quantos selos tem, quanto falta e o prêmio que já pode usar. Abre no navegador, sem baixar aplicativo." },
  { shot: "painel", t: "Para você, os números", d: "Quem voltou, quantos selos saíram, quais prêmios as pessoas mais pedem e em que horário a loja enche." }
] as const;

export function ProductScenes() {
  return (
    <section id="por-dentro" aria-labelledby="pd-t" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-20 sm:py-24">
      <h2 id="pd-t" className="max-w-[18ch] font-display text-4xl font-extrabold leading-tight tracking-[-.02em] sm:text-5xl">Veja como fica na sua loja</h2>
      <div className="mt-14 space-y-20">
        {SCENES.map((s, i) => (
          <div key={s.shot} className={cn("grid items-center gap-8 lg:gap-16", i % 2 ? "lg:grid-cols-[1.35fr_1fr]" : "lg:grid-cols-[1fr_1.35fr]")}>
            <div className={cn(i % 2 === 1 && "lg:order-2")}>
              <h3 className="font-display text-3xl font-bold tracking-[-.02em]">{s.t}</h3>
              <p className="mt-3 max-w-[44ch] text-lg text-ink-500">{s.d}</p>
            </div>
            <div className={cn("rounded-3xl p-6 sm:p-10", ["bg-brand-500", "bg-navy", "bg-brand-200"][i])}>
              <Device shot={s.shot} className={s.shot === "cliente" ? "mx-auto max-w-[250px]" : undefined} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
