/** Modo Caixa com PIN: quem está atendendo neste aparelho. Sem dependência do Supabase. */
import type { Cargo } from "./access.ts";

export type CounterPerson = { id: string; name: string; role?: Cargo; locked: boolean };
export type CounterSession = { id: string; name: string; token: string; expires_at: string; store: string; role?: Cargo };
export type ActivityRow = { key: string; name: string; day: string; stamps: number; sales: number; rewards: number; alerts: number };
export type PersonActivity = Omit<ActivityRow, "day"> & { days: ActivityRow[] };

/** Sem toque por este tempo, a tela volta aos nomes. */
export const IDLE_MS = 3 * 60_000;

const PIN_ON = "stamply.counter.pin"; // loja em que este aparelho pede PIN
const SESSION = "stamply.counter.person"; // sessionStorage: some ao fechar o navegador
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
export const onCounterChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const pinStore = () => localStorage.getItem(PIN_ON);
export function setPinStore(store: string | null) {
  if (store) localStorage.setItem(PIN_ON, store);
  else localStorage.removeItem(PIN_ON);
  setCounterSession(null);
}

/** Texto cru: serve de "retrato" estável para o React comparar. */
export const rawSession = () => sessionStorage.getItem(SESSION);
export function counterSession(raw = rawSession(), now = Date.now()): CounterSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as CounterSession;
    return s.token && new Date(s.expires_at).getTime() > now ? s : null;
  } catch { return null; }
}
export function setCounterSession(s: CounterSession | null) {
  if (s) sessionStorage.setItem(SESSION, JSON.stringify(s));
  else sessionStorage.removeItem(SESSION);
  emit();
}

/** Acrescenta a identificação só nas chamadas ao banco (as Edge Functions não a aceitam). */
export function withCounterToken(url: string, init?: RequestInit): RequestInit | undefined {
  if (typeof sessionStorage === "undefined" || !url.includes("/rest/v1/")) return init;
  const s = counterSession();
  if (!s) return init;
  const headers = new Headers(init?.headers);
  headers.set("x-counter-token", s.token);
  return { ...init, headers };
}

/** Junta os dias de cada pessoa; quem mais deu selos vem primeiro. */
export function byPerson(rows: readonly ActivityRow[]): PersonActivity[] {
  const m = new Map<string, PersonActivity>();
  for (const r of rows) {
    const p = m.get(r.key) ?? { key: r.key, name: r.name, stamps: 0, sales: 0, rewards: 0, alerts: 0, days: [] };
    p.stamps += r.stamps; p.sales += r.sales; p.rewards += r.rewards; p.alerts += r.alerts;
    p.days.push(r);
    m.set(r.key, p);
  }
  return [...m.values()].sort((a, b) => b.stamps - a.stamps || b.rewards - a.rewards || a.name.localeCompare(b.name, "pt-BR"));
}
