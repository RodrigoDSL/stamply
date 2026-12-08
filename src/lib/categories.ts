/**
 * Categorias fixas do sistema (estilo apps de delivery). O ícone vem daqui, nunca do texto da loja.
 * O banco guarda texto (restaurants.category); valores antigos são convertidos por sinônimos.
 * Puro, testado com node --test. Ícones: src/components/CategoryIcon.tsx.
 */
export type CategoryId =
  | "restaurantes" | "lanches" | "pizza" | "japonesa" | "cafes" | "padarias" | "doces" | "acai" | "bares"
  | "barbearias" | "petshop" | "academias" | "assistencia" | "outros";

export const SYSTEM_CATEGORIES: { id: CategoryId; label: string; aliases: string[] }[] = [
  { id: "restaurantes", label: "Restaurantes", aliases: ["restaurante", "restaurantes", "comida", "marmita", "self service"] },
  { id: "lanches", label: "Lanches", aliases: ["lanches", "lanche", "lanchonete", "hamburgueria", "hamburguer", "burger", "sanduiche"] },
  { id: "pizza", label: "Pizza", aliases: ["pizza", "pizzaria"] },
  { id: "japonesa", label: "Japonesa", aliases: ["japonesa", "japones", "sushi", "temakeria"] },
  { id: "cafes", label: "Cafés", aliases: ["cafes", "cafe", "cafeteria"] },
  { id: "padarias", label: "Padarias", aliases: ["padarias", "padaria", "panificadora"] },
  { id: "doces", label: "Doces e sorvetes", aliases: ["doces e sorvetes", "doceria", "doces", "confeitaria", "sorveteria", "sorvete", "gelateria"] },
  { id: "acai", label: "Açaí", aliases: ["acai"] },
  { id: "bares", label: "Bares", aliases: ["bares", "bar", "boteco", "cervejaria"] },
  { id: "barbearias", label: "Barbearias", aliases: ["barbearias", "barbearia", "barbeiro", "salao"] },
  { id: "petshop", label: "Pet shop", aliases: ["pet shop", "petshop", "pet"] },
  { id: "academias", label: "Academias", aliases: ["academias", "academia", "crossfit", "studio"] },
  { id: "assistencia", label: "Assistência técnica", aliases: ["assistencia tecnica", "assistencia", "conserto", "celular"] },
  { id: "outros", label: "Outros", aliases: ["outros", "outro"] }
];

/** Rótulos na ordem do sistema (seletores do lojista). */
export const CATEGORY_LABELS = SYSTEM_CATEGORIES.map((c) => c.label);

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function systemCategory(text: string | null | undefined): CategoryId {
  const t = norm(text ?? "");
  if (!t) return "outros";
  for (const c of SYSTEM_CATEGORIES) if (norm(c.label) === t || c.aliases.includes(t)) return c.id;
  for (const c of SYSTEM_CATEGORIES) if (c.id !== "outros" && c.aliases.some((a) => a.length > 3 && t.includes(a))) return c.id;
  return "outros";
}

export function categoryLabel(text: string | null | undefined): string {
  const id = systemCategory(text);
  return SYSTEM_CATEGORIES.find((c) => c.id === id)!.label;
}
