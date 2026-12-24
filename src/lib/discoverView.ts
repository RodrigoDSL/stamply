/** Tela Descobrir: busca, "Seus prêmios" e linhas de recompensa por loja. Puro, testado com node --test. */

type Rw = { id: string; name: string; stamps_cost: number; stock: number | null; image_url?: string | null };
type Store = { restaurant: { id: string; name: string }; rewards: Rw[]; balance: { balance: number } | null };

export type RewardStatus = "ready" | "missing" | "out_of_stock";
export type RewardRow<R extends Rw> = { reward: R; status: RewardStatus; missing: number; highlight: boolean };

export const normalizeText = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** A loja aparece se o nome bate ou se alguma recompensa bate (estas vêm em rewardIds para destaque). */
export function matchStore(s: Store, term: string): { match: boolean; rewardIds: string[] } {
  const t = normalizeText(term);
  if (!t) return { match: true, rewardIds: [] };
  const rewardIds = s.rewards.filter((r) => normalizeText(r.name).includes(t)).map((r) => r.id);
  return { match: normalizeText(s.restaurant.name).includes(t) || rewardIds.length > 0, rewardIds };
}

function row<R extends Rw>(r: R, bal: number, highlight = false): RewardRow<R> {
  if (r.stock !== null && r.stock <= 0) return { reward: r, status: "out_of_stock", missing: 0, highlight };
  const missing = Math.max(0, r.stamps_cost - bal);
  return { reward: r, status: missing === 0 ? "ready" : "missing", missing, highlight };
}
const rank = (x: RewardRow<Rw>) => (x.status === "ready" ? 0 : x.status === "missing" ? 1 : 2);

/** "Seus prêmios": só lojas onde o cliente tem selos. Pode resgatar → falta menos → esgotadas. */
export function myPrizes<S extends Store>(stores: S[]) {
  return stores
    .filter((s) => s.balance)
    .flatMap((s) => s.rewards.map((r) => ({ store: s, ...row(r as S["rewards"][number], s.balance!.balance) })))
    .sort((a, b) => rank(a) - rank(b) || a.missing - b.missing || a.reward.stamps_cost - b.reward.stamps_cost);
}

/** Recompensas no bloco da loja: as achadas pela busca primeiro, depois por custo; até `max`. */
export function storeRewardRows<S extends Store>(s: S, highlightIds: string[], max = 3) {
  const bal = s.balance?.balance ?? 0;
  const all = s.rewards
    .map((r) => row(r as S["rewards"][number], bal, highlightIds.includes(r.id)))
    .sort((a, b) => Number(b.highlight) - Number(a.highlight) || a.reward.stamps_cost - b.reward.stamps_cost);
  return { rows: all.slice(0, max), more: Math.max(0, all.length - max) };
}

/** Itens do cardápio que batem com a busca (nome ou descrição). Sem termo, nenhum. */
export function matchMenu<M extends { name: string; description: string | null }>(items: M[], term: string): M[] {
  const t = normalizeText(term);
  return t ? items.filter((m) => normalizeText(`${m.name} ${m.description ?? ""}`).includes(t)) : [];
}

export type PlaceSort = "near" | "prize" | "name";
export const PLACE_SORTS: { value: PlaceSort; label: string }[] = [
  { value: "near", label: "Recomendadas" },
  { value: "prize", label: "Prêmio mais perto" },
  { value: "name", label: "Nome (A a Z)" }
];

/** Reordena as lojas já filtradas. "near" mantém a ordem dos filtros (prêmio pronto e distância). */
export function sortPlaces<S extends Store>(list: S[], mode: PlaceSort): S[] {
  if (mode === "near") return list;
  if (mode === "name") return [...list].sort((a, b) => a.restaurant.name.localeCompare(b.restaurant.name, "pt-BR"));
  const missing = (s: S) => Math.min(Infinity, ...s.rewards.filter((r) => r.stock === null || r.stock > 0).map((r) => Math.max(0, r.stamps_cost - (s.balance?.balance ?? 0))));
  const m = new Map(list.map((s) => [s, missing(s)]));
  return [...list].sort((a, b) => (m.get(a)! === m.get(b)! ? 0 : m.get(a)! - m.get(b)!));
}

export type Highlight = { id: string; kind: "ready" | "challenge" | "campaign" | "first"; store: string; title: string; text: string; to: string; progress?: [number, number] };
type HlStore = Store & { restaurant: { id: string; name: string; slug: string } };

/** Destaques do topo: prêmio pronto, desafios em andamento e promoções; quem ainda não tem selo vê como começar. */
export function buildHighlights(stores: HlStore[],
  challenges: { id: string; title: string; visits_needed: number; bonus_stamps: number; progress: number; completed: boolean; restaurant_id: string }[],
  campaigns: { id: string; restaurant_id: string; name: string; rule_text: string; reward_name: string }[], max = 6): Highlight[] {
  const out: Highlight[] = [];
  const by = new Map(stores.map((s) => [s.restaurant.id, s.restaurant]));
  const ready = myPrizes(stores).filter((p) => p.status === "ready");
  if (ready.length === 1) out.push({ id: "ready", kind: "ready", store: by.get(ready[0].store.restaurant.id)!.name, title: ready[0].reward.name, text: "Seu prêmio está pronto para usar.", to: "/app/selos" });
  else if (ready.length) out.push({ id: "ready", kind: "ready", store: "Seus prêmios", title: `${ready.length} prêmios prontos`, text: "Escolha um e mostre no caixa.", to: "/app/selos" });
  if (stores.length && !stores.some((s) => s.balance)) out.push({ id: "first", kind: "first", store: "Comece agora", title: "Ganhe seu primeiro selo", text: "Comprou em uma loja parceira? Escaneie o QR do caixa.", to: "/app/escanear" });
  for (const c of challenges) {
    const r = by.get(c.restaurant_id);
    if (r && !c.completed) out.push({ id: c.id, kind: "challenge", store: r.name, title: `Ganhe +${c.bonus_stamps} ${c.bonus_stamps === 1 ? "selo" : "selos"}`, text: `${c.title}: ${c.visits_needed} visitas no prazo`, to: `/app/loja/${r.slug}`, progress: [c.progress, c.visits_needed] });
  }
  for (const c of campaigns) {
    const r = by.get(c.restaurant_id);
    if (r) out.push({ id: c.id, kind: "campaign", store: r.name, title: `${c.name}: ganhe ${c.reward_name}`, text: c.rule_text, to: `/app/loja/${r.slug}` });
  }
  return out.slice(0, max);
}
