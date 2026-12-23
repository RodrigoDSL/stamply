import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";

/** Lojas favoritas do cliente. Troca na hora na tela e desfaz se o banco recusar. */
export function useFavorites(userId: string | undefined) {
  const [ids, setIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    Promise.resolve()
      .then(() => supabase.from("customer_favorites").select("restaurant_id").eq("customer_id", userId))
      .then(({ data }) => { if (alive && data) setIds(new Set(data.map((r: { restaurant_id: string }) => r.restaurant_id))); })
      .catch(() => undefined); // sem favoritos carregados a tela segue normal
    return () => { alive = false; };
  }, [userId]);

  const toggle = useCallback(async (restaurantId: string) => {
    if (!userId) return;
    const was = ids.has(restaurantId);
    const flip = (on: boolean) => setIds((prev) => { const n = new Set(prev); if (on) n.add(restaurantId); else n.delete(restaurantId); return n; });
    flip(!was);
    const { error } = was
      ? await supabase.from("customer_favorites").delete().eq("customer_id", userId).eq("restaurant_id", restaurantId)
      : await supabase.from("customer_favorites").insert({ customer_id: userId, restaurant_id: restaurantId });
    if (error) { flip(was); toast.error("Não foi possível salvar o favorito."); return; }
    toast.success(was ? "Removida dos favoritos." : "Loja salva nos favoritos.");
  }, [ids, userId]);

  return { ids, toggle, isFav: (id: string) => ids.has(id) };
}
