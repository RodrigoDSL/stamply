/** Telefone brasileiro para exibir: (11) 98888-7777 ou (11) 3333-4444. Outro formato volta como veio. */
export function formatPhone(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  if (s.startsWith("+") && !s.replace(/[\s()-]/g, "").startsWith("+55")) return s;
  let d = s.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return s;
}
