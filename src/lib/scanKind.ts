/** O que o leitor do caixa ("Validar resgate") leu. Função pura. */
export type ScanKind =
  | { kind: "card"; code: string } // cartão da carteira (…/app/loja/<slug>?cartao=<código>)
  | { kind: "old_card" } // cartão salvo antes do código: atualiza no próximo selo
  | { kind: "redeem"; code: string } // resgate (…/r/<token>, 6 letras) ou vale de campanha (7)
  | { kind: "unknown" };

export function scanKind(raw: string): ScanKind {
  const t = (raw ?? "").trim();
  const card = t.match(/\/app\/loja\/[^?#\s]+\?(?:[^#\s]*&)?cartao=([A-Za-z0-9]+)/);
  if (card) return { kind: "card", code: card[1] };
  if (/^https?:\/\/[^\s]+\/app\/loja\/[^/?#\s]+\/?$/.test(t)) return { kind: "old_card" };
  if (/^https?:\/\/[^\s]+\/r\/[^/?#\s]+/.test(t)) return { kind: "redeem", code: t };
  if (/^[A-Za-z0-9]{6,7}$/.test(t)) return { kind: "redeem", code: t.toUpperCase() };
  return { kind: "unknown" };
}
