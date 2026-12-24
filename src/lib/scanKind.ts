/** O que o caixa leu ou digitou em "Validar resgate". Função pura: só separa o que nem vale consultar. */
export type ScanKind =
  | { kind: "code" } // cartão, resgate ou vale: o banco diz qual é (scan_counter_code)
  | { kind: "old_card" } // passe salvo antes de existir código: só tem o link da loja
  | { kind: "unknown" };

export function scanKind(raw: string): ScanKind {
  const t = (raw ?? "").trim();
  if (/\/app\/loja\/[^?#\s]+\?(?:[^#\s]*&)?cartao=[A-Za-z0-9]+/.test(t)) return { kind: "code" }; // QR antigo da carteira
  if (/^https?:\/\/[^\s]+\/app\/loja\/[^/?#\s]+\/?$/.test(t)) return { kind: "old_card" };
  if (/^https?:\/\/[^\s]+\/r\/[^/?#\s]+/.test(t)) return { kind: "code" }; // QR de resgate
  if (/^[a-f0-9]{32}$/i.test(t)) return { kind: "code" }; // QR do cartão
  if (/^[A-Za-z0-9]{6,7}$/.test(t.replace(/[\s-]/g, ""))) return { kind: "code" }; // código curto
  return { kind: "unknown" };
}
