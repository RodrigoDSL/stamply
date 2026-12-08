/** Kit de balcão: dados do cartaz. Funções puras. */

export function kitReward(rewards: readonly { name: string; stamps_cost: number; is_active: boolean }[]): { name: string; stamps: number } | null {
  const best = rewards.filter((r) => r.is_active).sort((a, b) => a.stamps_cost - b.stamps_cost)[0];
  return best ? { name: best.name, stamps: best.stamps_cost } : null;
}

export function storeLink(appUrl: string, slug: string): string {
  return `${appUrl.replace(/\/+$/, "")}/app/loja/${encodeURIComponent(slug)}`;
}

export type KitFormat = "a4" | "a5" | "tent" | "stickers" | "post";

export const KIT_FORMATS: { value: KitFormat; label: string; hint: string; page: string | null }[] = [
  { value: "a4", label: "Cartaz A4", hint: "Para a parede ou a vitrine.", page: "A4 portrait" },
  { value: "a5", label: "Mesa A5", hint: "Em um porta-folhas no caixa.", page: "A5 portrait" },
  { value: "tent", label: "Display de mesa", hint: "Imprima em A4, dobre ao meio e deixe em pé na mesa.", page: "A4 portrait" },
  { value: "stickers", label: "Adesivos", hint: "8 por folha A4, para sacolas, embalagens e cardápios.", page: "A4 portrait" },
  { value: "post", label: "Post para redes", hint: "Imagem 1080×1350 para Instagram e status do WhatsApp.", page: null }
];

/** Texto pronto para divulgar o programa (WhatsApp, Instagram, Google). */
export function shareText(storeName: string, reward: { name: string; stamps: number }, link: string): string {
  const selos = reward.stamps === 1 ? "1 selo" : `${reward.stamps} selos`;
  return `Agora a ${storeName} tem cartão fidelidade digital! A cada compra você ganha um selo e com ${selos} leva ${reward.name}. Sem cartão de papel: entre pelo link ${link}`;
}

/** Quebra um texto em linhas que caibam na largura (para desenhar no canvas). */
export function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + w).length > maxChars) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}
