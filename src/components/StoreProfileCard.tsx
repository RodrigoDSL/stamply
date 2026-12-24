import { ChevronRight } from "lucide-react";
import { storeProfile, type StoreProfileInput } from "@/lib/storeProfile";

/** Leva ao campo que falta e já deixa o cursor nele. */
function goTo(id: string) {
  const el = document.getElementById(id);
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

/** Quadro do perfil da loja: some quando está completo. */
export function StoreProfileCard({ store }: { store: StoreProfileInput }) {
  const items = storeProfile(store);
  const missing = items.filter((i) => !i.done);
  if (!missing.length) return null;
  const done = items.length - missing.length;
  return (
    <section className="card mb-6 p-5 sm:p-6" aria-labelledby="perfil-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="perfil-title" className="text-lg font-bold">Complete o perfil da loja</h2>
        <p className="text-sm font-semibold text-accent">{done} de {items.length}</p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-label="Perfil da loja" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {missing.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => goTo(i.field)} className="flex h-full min-h-[56px] w-full items-center gap-3 rounded-xl bg-ink-50 px-4 py-3 text-left hover:bg-brand-50">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{i.label}</span>
                <span className="block text-sm text-ink-500">{i.why}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
