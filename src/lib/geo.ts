/**
 * Localização: CEP (ViaCEP), geocodificação (Nominatim/OpenStreetMap) e distância.
 *
 * Nominatim (https://operations.osmfoundation.org/policies/nominatim/):
 *  - no máximo 1 requisição por segundo: todas as chamadas passam por uma fila;
 *  - identificação do app: enviamos User-Agent (o Firefox respeita; Chrome e Safari
 *    bloqueiam esse cabeçalho no navegador) e o Referer, que o navegador manda
 *    sozinho com o endereço do app;
 *  - resultados repetidos vêm de um cache em memória (nada é gravado no aparelho).
 */

export type LatLng = { lat: number; lng: number };
export type CepInfo = { cep: string; street: string; district: string; city: string; uf: string };

const APP_ID = "Stamply/1.0 (fidelidade digital; geocodificacao de lojas)";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const MIN_INTERVAL = 1100; // ms, com folga sobre 1 req/s

export const onlyDigits = (v: string) => v.replace(/\D/g, "");
export const formatCep = (v: string) => {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/** Busca o endereço de um CEP no ViaCEP. Devolve null se o CEP não existir. */
export async function lookupCep(raw: string): Promise<CepInfo | null> {
  const cep = onlyDigits(raw);
  if (cep.length !== 8) return null;
  const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
  if (!res.ok) throw new Error("Não foi possível consultar o CEP agora.");
  const j = (await res.json()) as { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
  if (j.erro) return null;
  return { cep, street: j.logradouro ?? "", district: j.bairro ?? "", city: j.localidade ?? "", uf: j.uf ?? "" };
}

// ---------- Fila do Nominatim (1 req/s) ---------------------------------
let last = 0;
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, LatLng | null>();

function throttled<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = last + MIN_INTERVAL - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return job();
  });
  queue = run.catch(() => undefined);
  return run;
}

async function nominatim(params: Record<string, string>): Promise<LatLng | null> {
  const qs = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "br", "accept-language": "pt-BR", ...params });
  const key = qs.toString();
  if (cache.has(key)) return cache.get(key)!;
  const result = await throttled(async () => {
    const res = await fetch(`${NOMINATIM}?${key}`, { headers: { "User-Agent": APP_ID, Accept: "application/json" } });
    if (res.status === 429) throw new Error("O serviço de mapas está ocupado. Tente de novo em alguns segundos.");
    if (!res.ok) throw new Error("Não foi possível localizar o endereço agora.");
    const arr = (await res.json()) as { lat: string; lon: string }[];
    const hit = arr[0];
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  });
  cache.set(key, result);
  return result;
}

/**
 * Geocodifica um endereço brasileiro, do mais preciso ao mais genérico:
 * rua + cidade/UF + CEP → rua + cidade/UF → CEP + cidade/UF → cidade/UF.
 * Devolve também a precisão alcançada.
 */
export async function geocodeAddress(a: { street?: string | null; city?: string | null; uf?: string | null; cep?: string | null }):
  Promise<{ point: LatLng; precision: "street" | "cep" | "city" } | null> {
  const street = a.street?.trim();
  const city = a.city?.trim();
  const state = a.uf?.trim();
  const cep = a.cep ? formatCep(a.cep) : "";
  const base: Record<string, string> = {};
  if (city) base.city = city;
  if (state) base.state = state;

  const attempts: { p: Record<string, string>; precision: "street" | "cep" | "city" }[] = [];
  if (street && city) {
    if (cep.length === 9) attempts.push({ p: { ...base, street, postalcode: cep }, precision: "street" });
    attempts.push({ p: { ...base, street }, precision: "street" });
  }
  if (cep.length === 9) attempts.push({ p: city ? { ...base, postalcode: cep } : { postalcode: cep }, precision: "cep" });
  if (city) attempts.push({ p: base, precision: "city" });

  for (const t of attempts) {
    const point = await nominatim(t.p);
    if (point) return { point, precision: t.precision };
  }
  return null;
}

/** CEP → coordenada (ViaCEP para achar rua/cidade, depois Nominatim). */
export async function geocodeCep(raw: string) {
  const info = await lookupCep(raw);
  if (!info) return null;
  const hit = await geocodeAddress({ street: info.street, city: info.city, uf: info.uf, cep: info.cep });
  return hit ? { ...hit, info } : null;
}

/** Distância em km entre dois pontos (fórmula de Haversine). */
export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "a 350 m", "a 1,2 km", "a 12 km". */
export function distanceLabel(km: number) {
  if (km < 1) return `a ${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `a ${km < 10 ? km.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : Math.round(km)} km`;
}

/** Posição do navegador (não é guardada em lugar nenhum). */
export function browserPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("unsupported"));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(e),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  });
}
