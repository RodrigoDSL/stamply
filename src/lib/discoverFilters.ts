/**
 * Filtros e ordenação da tela Descobrir (função pura, testada com node --test).
 *
 * Ordem: prêmio disponível primeiro, depois distância crescente (sem distância
 * no fim), depois nome. "Aberto agora" usa o fuso de cada loja.
 * Com maxKm ativo, lojas sem distância saem da lista; sem ele, ficam.
 */
import { openStatus, type OpeningSchedule } from "./openStatus.ts";

export type DiscoverFilters = { openNow: boolean; category: string | null; withReward: boolean; maxKm: number | null };

/** Dados mínimos de uma loja para filtrar (o plano chama de StoreCard; renomeado para não colidir com customerData). */
export type DiscoverItem = {
  id: string;
  name: string;
  category: string;
  schedule: OpeningSchedule | null;
  timeZone: string;
  distanceKm: number | null;
  availableRewards: number;
  /** Recompensas ativas do programa, independente do saldo. Loja com 0 não aparece na descoberta. */
  activeRewards: number;
};

const byName = new Intl.Collator("pt-BR", { sensitivity: "base" });

export function filterAndSort<T extends DiscoverItem>(stores: readonly T[], f: DiscoverFilters, now: Date): T[] {
  return stores
    .filter((s) => s.activeRewards > 0)
    .filter((s) => f.category === null || s.category === f.category)
    .filter((s) => !f.withReward || s.availableRewards > 0)
    .filter((s) => f.maxKm === null || (s.distanceKm !== null && s.distanceKm <= f.maxKm))
    .filter((s) => !f.openNow || openStatus(s.schedule, now, s.timeZone).open)
    .sort((a, b) => {
      const reward = Number(b.availableRewards > 0) - Number(a.availableRewards > 0);
      if (reward !== 0) return reward;
      if (a.distanceKm !== b.distanceKm) {
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      }
      return byName.compare(a.name, b.name);
    });
}
