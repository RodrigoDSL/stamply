import { rpcAll, supabase } from "./supabase";
import { fetchAll } from "./fetchAll";
import type { ReportInput } from "./report";
import { addDays, storeMidnight } from "./storeTime";

/** Busca todas as linhas do período (dias da loja), em páginas: o Supabase devolve no máximo 1000 por vez. */
export async function loadReportInput(restaurantId: string, from: string, to: string, tz: string): Promise<ReportInput> {
  const [a, b] = [storeMidnight(from, tz).toISOString(), storeMidnight(addDays(to, 1), tz).toISOString()];
  const [movements, sales, redemptions, campaigns, firstVisits, reviews] = await Promise.all([
    fetchAll<ReportInput["movements"][number]>((x, y) => supabase.from("stamp_movements").select("customer_id, kind, delta, created_at")
      .eq("restaurant_id", restaurantId).gte("created_at", a).lt("created_at", b).order("created_at").order("id").range(x, y)),
    fetchAll<ReportInput["sales"][number]>((x, y) => supabase.from("sale_qr_codes").select("amount, stamps, used_at")
      .eq("restaurant_id", restaurantId).eq("status", "used").gte("used_at", a).lt("used_at", b).order("used_at").order("id").range(x, y)),
    fetchAll<ReportInput["redemptions"][number]>((x, y) => supabase.from("redemptions").select("reward_name, stamps_cost, status, confirmed_at")
      .eq("restaurant_id", restaurantId).eq("status", "confirmed").gte("confirmed_at", a).lt("confirmed_at", b).order("confirmed_at").order("id").range(x, y)),
    fetchAll<ReportInput["campaigns"][number]>((x, y) => supabase.from("campaigns").select("title, channel, sent_at, recipients_count, email_sent, email_failed")
      .eq("restaurant_id", restaurantId).gte("sent_at", a).lt("sent_at", b).order("sent_at").order("id").range(x, y)),
    fetchAll<ReportInput["firstVisits"][number]>((x, y) => supabase.from("stamp_balances").select("customer_id, first_visit_at")
      .eq("restaurant_id", restaurantId).order("id").range(x, y)),
    rpcAll<{ rating: number; created_at: string }>("restaurant_reviews", { p_from: a, p_to: b }, "id")
  ]);
  return { movements, sales, redemptions, campaigns, firstVisits, reviews };
}
