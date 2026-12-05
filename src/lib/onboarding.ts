/** Primeiros passos do restaurante: estado de cada passo e se o assistente aparece. Função pura. */

export type OnboardingInput = {
  activeRewards: number;
  hasCover: boolean;
  hasSchedule: boolean;
  hasAddress: boolean;
  stampsGiven: number;
};

export type StepId = "reward" | "cover" | "schedule" | "address" | "firstStamp";
export type Step = { id: StepId; done: boolean; title: string; why: string; to: string };

export const WIZARD_SKIP_KEY = (restaurantId: string) => `stamply.onboarding.skip.${restaurantId}`;

export function hasAddressOf(r: { address: string | null; latitude?: number | null }): boolean {
  return Boolean(r.address?.trim()) || (r.latitude !== null && r.latitude !== undefined);
}

export function onboardingSteps(i: OnboardingInput): Step[] {
  return [
    { id: "reward", done: i.activeRewards > 0, title: "Primeira recompensa", why: "Sem prêmio, sua loja não aparece para os clientes.", to: "/restaurant/boas-vindas" },
    { id: "cover", done: i.hasCover, title: "Foto de capa", why: "Lojas com foto chamam mais atenção na busca.", to: "/restaurant/configuracoes" },
    { id: "schedule", done: i.hasSchedule, title: "Horário", why: 'Clientes filtram por "aberto agora".', to: "/restaurant/configuracoes" },
    { id: "address", done: i.hasAddress, title: "Endereço", why: "Aparece para quem está perto.", to: "/restaurant/configuracoes" },
    { id: "firstStamp", done: i.stampsGiven > 0, title: "Primeiro selo", why: "É aqui que o cliente começa a voltar.", to: "/restaurant/qr-venda" }
  ];
}

export function shouldShowWizard(i: OnboardingInput, skipped: boolean): boolean {
  return i.activeRewards === 0 && !skipped;
}
