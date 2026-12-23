/**
 * Destino depois do login (?next=…). Só aceita caminho interno do app.
 * Recusa outro site: "https://…", "//site", "/\\site" e variações com espaço ou caractere de controle.
 */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !/^\/(?!\/)/.test(next)) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u0020\u007f]/.test(next)) return null;
  return next;
}
