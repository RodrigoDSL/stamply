/** Links da página da loja. Funções puras. */
type Place = { name: string; address?: string | null; latitude?: number | null; longitude?: number | null };

/** Rota no Google Maps: pelas coordenadas quando houver, senão pelo endereço. Sem nenhum dos dois, null. */
export function directionsUrl(p: Place): string | null {
  if (p.latitude != null && p.longitude != null) return `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`;
  const a = p.address?.trim();
  if (!a) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${p.name}, ${a}`)}`;
}

/** Endereço público da loja, para compartilhar. */
export const storeShareUrl = (origin: string, slug: string) => `${origin.replace(/\/+$/, "")}/app/loja/${encodeURIComponent(slug)}`;
