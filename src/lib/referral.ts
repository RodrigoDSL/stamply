/** Link de indicação (puro, testado com node --test). */

export function referralLink(appUrl: string, code: string, slug: string): string {
  return `${appUrl.replace(/\/+$/, "")}/cadastro?ref=${encodeURIComponent(code)}&loja=${encodeURIComponent(slug)}`;
}

/** Lê ?ref e ?loja do cadastro; algo inválido → null (cadastro segue normal). */
export function readReferral(search: string): { ref: string; loja: string } | null {
  const p = new URLSearchParams(search);
  const ref = (p.get("ref") ?? "").trim().toUpperCase();
  const loja = (p.get("loja") ?? "").trim().toLowerCase();
  if (!/^[A-Z0-9]{4,16}$/.test(ref) || !/^[a-z0-9-]{1,80}$/.test(loja)) return null;
  return { ref, loja };
}
