import { supabase, rpc } from "./supabase";
import type { MenuItem, Program, Reward, Stats } from "./types";

/** Programa padrão da MARCA da loja (unidades da mesma marca compartilham o programa). */
export async function loadProgram(restaurantId: string) {
  const { data: r, error: re } = await supabase.from("restaurants").select("brand_id").eq("id", restaurantId).maybeSingle();
  if (re) throw re;
  const q = supabase.from("loyalty_programs").select("*").eq("is_default", true);
  const { data, error } = await (r?.brand_id ? q.eq("brand_id", r.brand_id) : q.eq("restaurant_id", restaurantId)).maybeSingle();
  if (error) throw error;
  return data as Program | null;
}

export async function loadRewards(programId: string) {
  const { data, error } = await supabase.from("rewards").select("*").eq("program_id", programId).order("sort_order").order("stamps_cost");
  if (error) throw error;
  return (data ?? []) as Reward[];
}

export async function loadStats(days: number) {
  const s = await rpc<Stats>("get_restaurant_stats", { p_days: days });
  if (!s.ok) throw new Error("not_restaurant");
  return s;
}

/** Nomes dos clientes (a RLS só libera perfis de quem já tem selos na loja). */
export async function loadNames(ids: string[]) {
  const uniq = Array.from(new Set(ids)).filter(Boolean);
  if (!uniq.length) return {} as Record<string, string>;
  const { data } = await supabase.from("profiles").select("id, full_name").in("id", uniq);
  return Object.fromEntries((data ?? []).map((p) => [p.id as string, (p.full_name as string) || "Cliente"])) as Record<string, string>;
}

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Todos os itens do cardápio do restaurante (ativos e pausados). */
export async function loadMenu(restaurantId: string) {
  const { data, error } = await supabase.from("menu_items").select("*").eq("restaurant_id", restaurantId).order("name");
  if (error) throw error;
  return (data ?? []).map((m) => ({ ...m, price: Number(m.price) })) as MenuItem[];
}
