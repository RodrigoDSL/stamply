import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type PublicPlan = { id: "essencial" | "pro"; name: string; price_cents: number };

/** Planos à venda (tabela plans). Lista vazia enquanto carrega ou se falhar. */
export function usePlans() {
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  useEffect(() => {
    let alive = true;
    supabase.from("plans").select("id, name, price_cents").order("price_cents")
      .then(({ data }) => { if (alive) setPlans((data ?? []) as PublicPlan[]); }, () => undefined);
    return () => { alive = false; };
  }, []);
  return plans;
}
