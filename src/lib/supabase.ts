import { createClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetchAll";
import { setCounterSession, withCounterToken } from "./counter";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const supabaseConfigured = Boolean(url && key);

export const supabase = createClient(url ?? "https://placeholder.supabase.co", key ?? "placeholder", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: localStorage },
  // Modo Caixa com PIN: diz ao banco quem está atendendo neste aparelho
  global: { fetch: (input, init) => fetch(input, withCounterToken(String(input instanceof Request ? input.url : input), init)) }
});

/** Resposta padrão das funções de regra do banco. */
export type RpcResult<T = Record<string, unknown>> = ({ ok: true } & T) | { ok: false; error: string; [k: string]: unknown };

/** Chama uma função do banco e lança erro só para falhas técnicas (rede, permissão). */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) {
    // PIN trocado, pessoa removida ou prazo vencido: a tela volta aos nomes
    if (/counter_session_ended/.test(error.message)) setCounterSession(null);
    throw error;
  }
  return data as T;
}

/** Função do banco que devolve lista: busca todas as páginas (o Supabase corta em 1000 linhas), na ordem de `key`. */
export const rpcAll = <T>(fn: string, args: Record<string, unknown>, key: string) =>
  fetchAll<T>((a, b) => supabase.rpc(fn, args).order(key).range(a, b) as unknown as PromiseLike<{ data: T[] | null; error: unknown }>);
