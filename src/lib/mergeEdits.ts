/**
 * Junta dados novos do servidor com o formulário aberto: campo que o usuário mudou e ainda não salvou fica;
 * o resto vem do servidor. Trocar de loja descarta a edição. Puro, testado com node --test.
 */
export function mergeEdits<T extends { id: string }>(editing: T | null, before: T | null, server: T): T {
  if (!editing || !before || editing.id !== server.id || before.id !== server.id) return server;
  const out = { ...server };
  for (const k of Object.keys(editing) as (keyof T)[]) {
    if (JSON.stringify(editing[k]) !== JSON.stringify(before[k])) out[k] = editing[k];
  }
  return out;
}
