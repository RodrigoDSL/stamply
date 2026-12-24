/** Recarrega a página, no máximo 1 vez por minuto (evita laço) e só com internet. Puro, testado com node --test. */
const KEY = "stamply:reload";
const WAIT = 60_000;

type Win = {
  navigator: { onLine: boolean };
  sessionStorage: Pick<Storage, "getItem" | "setItem">;
  location: { reload: () => void };
};

export function reloadOnce(win: Win, now = Date.now()): boolean {
  if (!win.navigator.onLine) return false;
  try {
    const last = Number(win.sessionStorage.getItem(KEY) ?? 0);
    if (now - last < WAIT) return false;
    win.sessionStorage.setItem(KEY, String(now));
  } catch {
    return false; // sem armazenamento não dá para garantir que não vira laço
  }
  win.location.reload();
  return true;
}
