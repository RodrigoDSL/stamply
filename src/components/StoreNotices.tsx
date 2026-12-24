import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Gift } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { isAdmin } from "@/lib/access";
import { rpc, supabase } from "@/lib/supabase";
import { cn, plural } from "@/lib/format";

export type StoreNotice = { id: string; kind: string; title: string; body: string; url: string; created_at: string; unread: boolean };
export const NOTICES_SEEN = "stamply:notices-seen";

/** Sino do dono e do gerente: quantos avisos novos, ao vivo. */
export function NoticesBell({ dark }: { dark?: boolean }) {
  const { restaurant, role } = useAuth();
  const [n, setN] = useState(0);
  const show = isAdmin(role) && !!restaurant;
  useEffect(() => {
    if (!show) return;
    let alive = true;
    const load = () => { rpc<StoreNotice[]>("store_notices_list").then((x) => { if (alive) setN((x ?? []).filter((i) => i.unread).length); }).catch(() => undefined); };
    load();
    const seen = () => setN(0);
    addEventListener(NOTICES_SEEN, seen);
    const ch = supabase.channel(`avisos-${dark ? "cel" : "pc"}-${restaurant!.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "store_notices", filter: `restaurant_id=eq.${restaurant!.id}` }, load).subscribe();
    return () => { alive = false; removeEventListener(NOTICES_SEEN, seen); supabase.removeChannel(ch); };
  }, [show, restaurant?.id, dark]);
  if (!show) return null;
  return (
    <Link to="/restaurant/avisos" aria-label={n ? `Avisos, ${plural(n, "novo", "novos")}` : "Avisos"}
      className={cn("relative grid h-11 w-11 place-items-center rounded-lg", dark ? "text-white hover:bg-white/10" : "text-muted hover:bg-subtle hover:text-fg")}>
      <Bell className="h-5 w-5" />
      {n > 0 && <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-500 px-1 text-[11px] font-bold text-navy">{n > 9 ? "9+" : n}</span>}
    </Link>
  );
}

/** Balcão: resgates que os clientes abriram e ainda não foram entregues. Sem o código: quem mostra é o cliente. */
export function WaitingRedemptions() {
  const { restaurant } = useAuth();
  const [list, setList] = useState<{ id: string; reward_name: string; expires_at: string }[]>([]);
  useEffect(() => {
    if (!restaurant) return;
    let alive = true;
    const load = async () => {
      const { data } = await supabase.from("redemptions").select("id, reward_name, expires_at").eq("restaurant_id", restaurant.id)
        .eq("status", "pending").gt("expires_at", new Date().toISOString()).order("created_at").limit(20);
      if (alive && data) setList(data as typeof list);
    };
    const go = () => { load().catch(() => undefined); };
    go();
    const t = setInterval(go, 20_000); // também tira os que venceram
    const ch = supabase.channel("esperando-" + restaurant.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "redemptions", filter: `restaurant_id=eq.${restaurant.id}` }, go).subscribe();
    return () => { alive = false; clearInterval(t); supabase.removeChannel(ch); };
  }, [restaurant?.id]);
  if (!list.length) return null;
  const names = [...new Set(list.map((x) => x.reward_name))];
  return (
    <Link to="/restaurant/validar" role="status" className="mt-5 flex items-center gap-4 rounded-2xl border-2 border-brand-500 bg-surface p-5">
      <Gift className="h-8 w-8 shrink-0 text-brand-500" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold">{plural(list.length, "resgate esperando", "resgates esperando")}</span>
        <span className="block truncate text-muted">{names.slice(0, 3).join(", ")}{names.length > 3 ? ` e mais ${names.length - 3}` : ""}</span>
      </span>
      <span className="shrink-0 font-semibold text-accent">Validar</span>
    </Link>
  );
}
