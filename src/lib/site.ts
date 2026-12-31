/** Os dois sites públicos do Stamply: o da loja (/) e o do cliente (/clientes). Puro, sem DOM. */
export type Audience = "customer" | "partner";

type Site = { manifest: string; appName: string; home: string; login: string; signup: string; help: string; title: string; description: string };

export const SITES: Record<Audience, Site> = {
  customer: {
    manifest: "/manifest.webmanifest", appName: "Stamply",
    home: "/clientes", login: "/login", signup: "/cadastro", help: "/ajuda",
    title: "Stamply: selos e prêmios nas suas lojas",
    description: "Junte selos nos cafés, padarias e restaurantes do seu bairro e troque por prêmios. Grátis e sem baixar nada."
  },
  partner: {
    manifest: "/parceiros.webmanifest", appName: "Stamply Loja",
    home: "/", login: "/restaurant/login", signup: "/restaurant/cadastro", help: "/parceiros/ajuda",
    title: "Stamply: fidelidade digital para restaurantes",
    description: "Programa de fidelidade digital para cafés, padarias e restaurantes: selos no caixa, campanhas e relatórios. 14 dias grátis."
  }
};

const PARTNER_PATH = /^\/($|(parceiros|restaurant)(\/|$))/;

/** De quem é a página: a inicial, /parceiros e /restaurant são da loja; o resto é do cliente. */
export const audienceOf = (pathname: string): Audience => (PARTNER_PATH.test(pathname) ? "partner" : "customer");
