/** Rascunhos de formulário no sessionStorage (uma chave por tela). Puro; o hook fica em useDraft.ts. */
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

export const draftKey = (screen: string) => `stamply-draft:${screen}`;

export function readDraft<T>(s: Store, screen: string, fallback: T): T {
  try {
    const raw = s.getItem(draftKey(screen));
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeDraft<T>(s: Store, screen: string, value: T) {
  try {
    if (value === "" || value === null || value === undefined) s.removeItem(draftKey(screen));
    else s.setItem(draftKey(screen), JSON.stringify(value));
  } catch { /* sem armazenamento: o rascunho vale só na memória */ }
}

export function clearDraft(s: Store, screen: string) {
  try { s.removeItem(draftKey(screen)); } catch { /* ignora */ }
}
