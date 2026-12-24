/**
 * Erro de uma Edge Function em algo que dá para mostrar.
 * Quando a função responde 4xx/5xx, o supabase-js só diz "non-2xx status code" (em inglês);
 * a explicação de verdade ("CPF ou CNPJ inválido.") está no corpo da resposta. Função pura.
 */
export async function functionError(error: unknown): Promise<Error> {
  const e = error as { message?: string; context?: unknown } | null;
  const res = e?.context as { json?: () => Promise<unknown> } | undefined;
  if (typeof res?.json === "function") {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
    if (typeof body?.message === "string" && body.message.trim()) return new Error(body.message);
  }
  return new Error(e?.message ?? "");
}
