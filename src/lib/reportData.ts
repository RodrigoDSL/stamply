import { supabase } from "./supabase";
import type { ReportInput } from "./report";

const LIMIT = 20000;

/** Busca as linhas do período (com 1 dia de folga para o fuso); o filtro exato é feito em buildReport. */
export async function loadReportInput(restaurantId: string, from: string, to: string): Promise<ReportInput> {
  const start = new Date(`${from}T00:00:00Z`); start.setUTCDate(start.getUTCDate() - 1);
  const end = new Date(`${to}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 2);
  const [a, b] = [start.toISOString(), end.toISOString()];

  const [mov, sales, red, camp, bal, rev] = await Promise.all([
    supabase.from("stamp_movements").select("customer_id, kind, delta, created_at")
      .eq("restaurant_id", restaurantId).gte("created_at", a).lt("created_at", b).limit(LIMIT),
    supabase.from("sale_qr_codes").select("amount, stamps, used_at")
      .eq("restaurant_id", restaurantId).eq("status", "used").gte("used_at", a).lt("used_at", b).limit(LIMIT),
    supabase.from("redemptions").select("reward_name, stamps_cost, status, confirmed_at")
      .eq("restaurant_id", restaurantId).eq("status", "confirmed").gte("confirmed_at", a).lt("confirmed_at", b).limit(LIMIT),
    supabase.from("campaigns").select("title, channel, sent_at, recipients_count, email_sent, email_failed")
      .eq("restaurant_id", restaurantId).gte("sent_at", a).lt("sent_at", b),
    supabase.from("stamp_balances").select("customer_id, first_visit_at").eq("restaurant_id", restaurantId).limit(LIMIT),
    supabase.rpc("restaurant_reviews", { p_from: a, p_to: b })
  ]);
  for (const r of [mov, sales, red, camp, bal, rev]) if (r.error) throw r.error;

  return {
    movements: mov.data ?? [],
    sales: sales.data ?? [],
    redemptions: red.data ?? [],
    campaigns: camp.data ?? [],
    firstVisits: bal.data ?? [],
    reviews: ((rev.data ?? []) as { rating: number; created_at: string }[])
  };
}
