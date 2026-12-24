/** Os dois sites públicos do Stamply: o do cliente (/) e o do parceiro (/parceiros). Puro, sem DOM. */
export type Audience = "customer" | "partner";

type Site = { manifest: string; appName: string; home: string; login: string; signup: string; help: string; title: string; description: string };

export const SITES: Record<Audience, Site> = {
  customer: {
    manifest: "/manifest.webmanifest", appName: "Stamply",
    home: "/", login: "/login", signup: "/cadastro", help: "/ajuda",
    title: "Stamply: selos e prêmios nas suas lojas",
    description: "Junte selos nos cafés, padarias e restaurantes do seu bairro e troque por prêmios. Grátis e sem baixar nada."
  },
  partner: {
    manifest: "/parceiros.webmanifest", appName: "Stamply Loja",
    home: "/parceiros", login: "/restaurant/login", signup: "/restaurant/cadastro", help: "/parceiros/ajuda",
    title: "Stamply para Parceiros: fidelidade para a sua loja",
    description: "Programa de fidelidade digital para cafés, padarias e restaurantes: selos no caixa, campanhas e relatórios. 14 dias grátis."
  }
};

const PARTNER_PATH = /^\/(parceiros|restaurant)(\/|$)/;

/** De quem é a página: tudo em /parceiros e /restaurant é do parceiro; o resto é do cliente. */
export const audienceOf = (pathname: string): Audience => (PARTNER_PATH.test(pathname) ? "partner" : "customer");
