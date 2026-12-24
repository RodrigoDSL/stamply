/** O que falta no perfil da loja, visto pelo cliente no app. Função pura (testada com node --test). */

export type StoreProfileInput = {
  logo_url?: string | null;
  cover_url?: string | null;
  description?: string | null;
  phone?: string | null;
  instagram?: string | null;
  address?: string | null;
  google_review_url?: string | null;
  opening_schedule?: object | null;
};

/** `field` é o id do campo em Configurações, para levar a pessoa direto a ele. */
export type ProfileItem = { id: string; label: string; why: string; field: string; done: boolean };

const has = (v: string | null | undefined) => !!v?.trim();

export function storeProfile(r: StoreProfileInput): ProfileItem[] {
  return [
    { id: "logo", label: "Logo", why: "Identifica a loja na lista e no cartão de selos.", field: "slogo", done: has(r.logo_url) },
    { id: "cover", label: "Foto de capa", why: "É a primeira imagem que o cliente vê.", field: "scover", done: has(r.cover_url) },
    { id: "description", label: "Descrição", why: "Conta em uma frase o que a loja serve.", field: "sd", done: has(r.description) },
    { id: "schedule", label: "Horário", why: "Mostra se a loja está aberta agora.", field: "shours", done: Object.values(r.opening_schedule ?? {}).some(Boolean) },
    { id: "address", label: "Endereço", why: "Faz a loja aparecer para quem está perto.", field: "sa", done: has(r.address) },
    { id: "phone", label: "Telefone ou WhatsApp", why: "O cliente fala com a loja com um toque.", field: "sp", done: has(r.phone) },
    { id: "instagram", label: "Instagram", why: "Leva o cliente para as novidades da loja.", field: "si", done: has(r.instagram) },
    { id: "google", label: "Link de avaliação no Google", why: "Convida quem gostou a avaliar a loja.", field: "sg", done: has(r.google_review_url) }
  ];
}
