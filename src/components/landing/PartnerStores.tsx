import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { categoryLabel, SYSTEM_CATEGORIES, systemCategory, type CategoryId } from "@/lib/categories";
import { SITES } from "@/lib/site";
import { cn } from "@/lib/format";
import { Photo } from "@/components/Photo";

type Store = { id: string; name: string; slug: string; category: string; city: string | null; brand_color: string; cover_url: string | null };

/** Com menos lojas que isto a vitrine passaria impressão de vazio: mostramos o convite para criar a conta. */
export const MIN_STORES = 3;

export function PartnerStores() {
  const [stores, setStores] = useState<Store[] | null>(null);
  const [cat, setCat] = useState<CategoryId | null>(null);

  useEffect(() => {
    supabase.from("restaurants").select("id, name, slug, category, city, brand_color, cover_url").eq("is_active", true)
      .order("created_at", { ascending: false }).limit(60)
      .then(({ data }) => setStores((data ?? []) as Store[]), () => setStores([]));
  }, []);

  const cats = useMemo(() => {
    const has = new Set((stores ?? []).map((s) => systemCategory(s.category)));
    return SYSTEM_CATEGORIES.filter((c) => has.has(c.id));
  }, [stores]);

  if (!stores) return null;
  if (stores.length < MIN_STORES) {
    return (
      <section aria-labelledby="lj-t" className="mx-auto max-w-6xl px-5 pb-20 sm:pb-24">
        <div className="grid items-center gap-6 border-y-2 border-dashed border-ink-200 py-10 md:grid-cols-[1fr_auto]">
          <div>
            <h2 id="lj-t" className="font-display text-3xl font-extrabold tracking-[-.02em]">As primeiras lojas estão entrando agora</h2>
            <p className="mt-2 max-w-[58ch] text-lg text-ink-500">Cafés, padarias, pizzarias, açaís e restaurantes. Tem um lugar que você ama? Mostre o Stamply para o dono.</p>
          </div>
          <Link to={SITES.customer.signup} className="inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-navy px-6 font-semibold hover:bg-ink-50">Quero juntar selos</Link>
        </div>
      </section>
    );
  }

  const list = stores.filter((s) => !cat || systemCategory(s.category) === cat).slice(0, 8);
  return (
    <section id="lojas" aria-labelledby="lj-t" className="mx-auto max-w-6xl scroll-mt-6 px-5 pb-20 sm:pb-24">
      <h2 id="lj-t" className="font-display text-4xl font-extrabold tracking-[-.02em] sm:text-5xl">Onde juntar selos</h2>
      {cats.length > 1 && (
        <div role="group" aria-label="Filtrar por tipo" className="mt-6 flex flex-wrap gap-2">
          {[{ id: null, label: "Todas" }, ...cats].map((c) => (
            <button key={c.id ?? "todas"} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}
              className={cn("min-h-[44px] rounded-full px-4 text-sm font-semibold", cat === c.id ? "bg-navy text-white" : "bg-ink-50 hover:bg-ink-100")}>{c.label}</button>
          ))}
        </div>
      )}
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
        {list.map((s) => (
          <li key={s.id}>
            <Link to={`/loja/${s.slug}`} className="group block">
              <div className="aspect-[4/3] overflow-hidden rounded-2xl"><Photo src={s.cover_url} alt="" color={s.brand_color} fallback={<span className="font-display text-3xl font-bold">{s.name.slice(0, 1)}</span>} /></div>
              <p className="mt-3 font-semibold group-hover:underline">{s.name}</p>
              <p className="text-sm text-ink-500">{categoryLabel(s.category)}{s.city ? `, ${s.city}` : ""}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
