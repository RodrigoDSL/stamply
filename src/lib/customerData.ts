import { supabase } from "./supabase";
import { programForRestaurant } from "./brand.ts";
import type { Balance, MenuItem, Movement, Program, Redemption, Restaurant, Reward } from "./types";

export interface StoreCard {
  restaurant: Restaurant;
  program: Program | null;
  rewards: Reward[];
  balance: Balance | null;
}

/** Recompensa mais barata ainda não alcançada (para "Faltam X selos"). */
export function nextReward(rewards: Reward[], balance: number) {
  return rewards.filter((r) => r.stamps_cost > balance).sort((a, b) => a.stamps_cost - b.stamps_cost)[0] ?? null;
}

export function availableRewards(rewards: Reward[], balance: number) {
  return rewards.filter((r) => r.stamps_cost <= balance && (r.stock === null || r.stock > 0));
}

/** Lojas parceiras com programa padrão, recompensas ativas e o saldo do cliente. */
export async function loadStores(userId: string): Promise<StoreCard[]> {
  const [rs, ps, rw, bs] = await Promise.all([
    supabase.from("restaurants").select("*").eq("is_active", true).order("name"),
    supabase.from("loyalty_programs").select("*").eq("is_default", true).eq("is_active", true),
    supabase.from("rewards").select("*").eq("is_active", true).order("stamps_cost"),
    supabase.from("stamp_balances").select("*").eq("customer_id", userId)
  ]);
  for (const r of [rs, ps, rw, bs]) if (r.error) throw r.error;
  const programs = (ps.data ?? []) as Program[];
  const rewards = (rw.data ?? []) as Reward[];
  const balances = (bs.data ?? []) as Balance[];
  return ((rs.data ?? []) as Restaurant[]).map((restaurant) => {
    const program = programForRestaurant(programs, restaurant);
    return {
      restaurant,
      program,
      rewards: program ? rewards.filter((x) => x.program_id === program.id) : [],
      balance: program ? balances.find((b) => b.program_id === program.id) ?? null : null
    };
  });
}

export async function loadStore(userId: string, slug: string): Promise<StoreCard | null> {
  const { data: restaurant, error } = await supabase.from("restaurants").select("*").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (!restaurant) return null;
  const { data: program } = await supabase
    .from("loyalty_programs").select("*").eq("brand_id", restaurant.brand_id).eq("is_default", true).maybeSingle();
  if (!program) return { restaurant: restaurant as Restaurant, program: null, rewards: [], balance: null };
  const [rw, b] = await Promise.all([
    supabase.from("rewards").select("*").eq("program_id", program.id).eq("is_active", true).order("sort_order").order("stamps_cost"),
    supabase.from("stamp_balances").select("*").eq("program_id", program.id).eq("customer_id", userId).maybeSingle()
  ]);
  if (rw.error) throw rw.error;
  return {
    restaurant: restaurant as Restaurant,
    program: program as Program,
    rewards: (rw.data ?? []) as Reward[],
    balance: (b.data as Balance) ?? null
  };
}

/** Itens ativos do cardápio de uma loja (a RLS já esconde os pausados). */
export async function loadStoreMenu(restaurantId: string) {
  const { data, error } = await supabase.from("menu_items").select("*").eq("restaurant_id", restaurantId).eq("active", true).order("name");
  if (error) throw error;
  return (data ?? []).map((m) => ({ ...m, price: Number(m.price) })) as MenuItem[];
}

/**
 * Histórico do cliente: movimentações com a capa da loja e, nos resgates, a foto da
 * recompensa (rewards.image_url). Não há foto por selo (desenho, seção 5 A4).
 * Recompensa apagada ou pausada volta sem foto e a tela usa o fallback.
 */
export async function loadHistory(userId: string) {
  const [m, r] = await Promise.all([
    supabase.from("stamp_movements")
      .select("*, restaurants(name, brand_color, slug, cover_url), redemptions(reward_name, rewards(image_url))")
      .eq("customer_id", userId).order("created_at", { ascending: false }).limit(300),
    supabase.from("redemptions").select("*, restaurants(name, brand_color, slug)")
      .eq("customer_id", userId).eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
  ]);
  if (m.error) throw m.error;
  return { moves: (m.data ?? []) as unknown as Movement[], open: (r.data ?? []) as Redemption[] };
}
