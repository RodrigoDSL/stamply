import { Beer, ChefHat, Coffee, Croissant, Dumbbell, Fish, Grape, IceCreamCone, LayoutGrid, PawPrint, Pizza, Sandwich, Scissors, Store, Wrench, type LucideIcon } from "lucide-react";
import type { CategoryId } from "@/lib/categories";

/** Ícone e cor padrão de cada categoria do sistema (nunca do texto da loja). */
export const CATEGORY_ICON: Record<CategoryId | "todas", { icon: LucideIcon; bg: string; fg: string }> = {
  todas: { icon: LayoutGrid, bg: "bg-ink-800", fg: "text-white" },
  restaurantes: { icon: ChefHat, bg: "bg-orange-100", fg: "text-orange-600" },
  lanches: { icon: Sandwich, bg: "bg-amber-100", fg: "text-amber-700" },
  pizza: { icon: Pizza, bg: "bg-red-100", fg: "text-red-600" },
  japonesa: { icon: Fish, bg: "bg-rose-100", fg: "text-rose-600" },
  cafes: { icon: Coffee, bg: "bg-stone-200", fg: "text-stone-700" },
  padarias: { icon: Croissant, bg: "bg-yellow-100", fg: "text-yellow-700" },
  doces: { icon: IceCreamCone, bg: "bg-pink-100", fg: "text-pink-600" },
  acai: { icon: Grape, bg: "bg-purple-100", fg: "text-purple-700" },
  bares: { icon: Beer, bg: "bg-amber-100", fg: "text-amber-600" },
  barbearias: { icon: Scissors, bg: "bg-slate-200", fg: "text-slate-700" },
  petshop: { icon: PawPrint, bg: "bg-emerald-100", fg: "text-emerald-700" },
  academias: { icon: Dumbbell, bg: "bg-sky-100", fg: "text-sky-700" },
  assistencia: { icon: Wrench, bg: "bg-indigo-100", fg: "text-indigo-700" },
  outros: { icon: Store, bg: "bg-ink-100", fg: "text-ink-600" }
};

export function CategoryIcon({ id, className = "h-7 w-7" }: { id: CategoryId | "todas"; className?: string }) {
  const { icon: Icon, fg } = CATEGORY_ICON[id];
  return <Icon className={`${className} ${fg}`} aria-hidden />;
}
