import { useCallback, useEffect, useState } from "react";
import { clearDraft, readDraft, writeDraft } from "./draft";

/**
 * useState que guarda o valor como rascunho no sessionStorage (chave por tela) e o restaura ao montar.
 * `clear()` apaga o rascunho (chame após enviar com sucesso). Passe `screen = null` para desligar.
 */
export function useDraft<T>(screen: string | null, initial: T) {
  const [value, setValue] = useState<T>(() => (screen ? readDraft(sessionStorage, screen, initial) : initial));
  useEffect(() => { if (screen) writeDraft(sessionStorage, screen, value); }, [screen, value]);
  const clear = useCallback(() => { if (screen) clearDraft(sessionStorage, screen); }, [screen]);
  return [value, setValue, clear] as const;
}
