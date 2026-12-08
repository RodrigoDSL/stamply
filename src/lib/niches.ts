import { systemCategory, type CategoryId } from "./categories.ts";
/** Modelos prontos por nicho: configuração inicial do programa. Funções puras. */

export type NicheReward = { name: string; stamps_cost: number; daily_limit?: number; customer_daily_limit?: number };
export type Niche = {
  id: "restaurante" | "barbearia" | "petshop" | "assistencia" | "academia";
  label: string;
  emoji: string;
  category: string;
  stamps_required: number;
  /** como o selo é dado no caixa, em uma frase */
  stampRule: string;
  rewards: NicheReward[];
  /** primeira campanha sugerida */
  campaign: { title: string; message: string };
};

export const NICHES: Niche[] = [
  {
    id: "restaurante", label: "Restaurante", emoji: "🍽️", category: "Restaurantes", stamps_required: 10,
    stampRule: "1 selo por refeição paga.",
    rewards: [
      { name: "Sobremesa grátis", stamps_cost: 5, daily_limit: 20 },
      { name: "Refeição grátis", stamps_cost: 10, customer_daily_limit: 1 }
    ],
    campaign: { title: "Sentimos sua falta", message: "Volte esta semana e ganhe um selo extra no seu cartão." }
  },
  {
    id: "barbearia", label: "Barbearia", emoji: "💈", category: "Barbearias", stamps_required: 8,
    stampRule: "1 selo por corte ou barba.",
    rewards: [
      { name: "Barba grátis", stamps_cost: 5, customer_daily_limit: 1 },
      { name: "Corte grátis", stamps_cost: 8, customer_daily_limit: 1 }
    ],
    campaign: { title: "Hora de dar um trato", message: "Já faz um tempo desde o último corte. Agende e ganhe selo em dobro." }
  },
  {
    id: "petshop", label: "Pet shop", emoji: "🐾", category: "Pet shop", stamps_required: 10,
    stampRule: "1 selo por banho, tosa ou compra acima do valor mínimo.",
    rewards: [
      { name: "Hidratação grátis no banho", stamps_cost: 5, customer_daily_limit: 1 },
      { name: "Banho grátis", stamps_cost: 10, customer_daily_limit: 1 }
    ],
    campaign: { title: "Seu pet merece um banho", message: "Traga seu pet esta semana e ganhe um selo extra." }
  },
  {
    id: "assistencia", label: "Assistência técnica", emoji: "🔧", category: "Assistência técnica", stamps_required: 5,
    stampRule: "1 selo por serviço concluído.",
    rewards: [
      { name: "Limpeza grátis do aparelho", stamps_cost: 3, customer_daily_limit: 1 },
      { name: "Película grátis", stamps_cost: 5, customer_daily_limit: 1 }
    ],
    campaign: { title: "Revisão preventiva", message: "Faça uma revisão do seu aparelho este mês e ganhe um selo extra." }
  },
  {
    id: "academia", label: "Academia", emoji: "🏋️", category: "Academias", stamps_required: 12,
    stampRule: "1 selo por mensalidade paga em dia.",
    rewards: [
      { name: "Avaliação física grátis", stamps_cost: 6, customer_daily_limit: 1 },
      { name: "Camiseta da academia", stamps_cost: 12, customer_daily_limit: 1 }
    ],
    campaign: { title: "Bora voltar ao treino", message: "Sentimos sua falta. Volte esta semana e ganhe um selo extra." }
  }
];

export const nicheById = (id: string): Niche | undefined => NICHES.find((n) => n.id === id);

/** Linhas de recompensa prontas para inserir, na ordem do modelo. */
export function nicheRewardRows(n: Niche, restaurantId: string, programId: string) {
  return n.rewards.map((r, i) => ({
    restaurant_id: restaurantId, program_id: programId, name: r.name, stamps_cost: r.stamps_cost,
    daily_limit: r.daily_limit ?? null, customer_daily_limit: r.customer_daily_limit ?? null, is_active: true, sort_order: i + 1
  }));
}

/** Sugere o modelo pela categoria da loja (cadastro), quando há um que combine. */
export function suggestNiche(category: string | null | undefined): Niche["id"] | null {
  if (!(category ?? "").trim()) return null;
  // pela categoria do sistema (aceita os nomes antigos que as lojas já tinham)
  const id = systemCategory(category);
  const byCat: Partial<Record<CategoryId, Niche["id"]>> = {
    barbearias: "barbearia", petshop: "petshop", assistencia: "assistencia", academias: "academia",
    restaurantes: "restaurante", lanches: "restaurante", pizza: "restaurante", japonesa: "restaurante", cafes: "restaurante",
    padarias: "restaurante", doces: "restaurante", acai: "restaurante", bares: "restaurante"
  };
  return byCat[id] ?? null;
}
