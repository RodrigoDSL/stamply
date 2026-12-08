/** Tema da área do cliente: claro, escuro ou seguir o celular. Salvo só no navegador. Puro + helpers de DOM. */
export type ThemeChoice = "light" | "dark" | "system";
export const THEME_KEY = "stamply-theme";

export function readTheme(storage: { getItem(k: string): string | null }): ThemeChoice {
  try {
    const v = storage.getItem(THEME_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

export const resolveTheme = (c: ThemeChoice, prefersDark: boolean): "light" | "dark" =>
  c === "system" ? (prefersDark ? "dark" : "light") : c;

export const isCustomerPath = (p: string) => p === "/app" || p.startsWith("/app/");

/** Liga/desliga a classe .dark no <html> (o mesmo que o script de index.html faz antes de a tela aparecer). */
export function applyTheme(on: boolean) {
  const choice = readTheme(localStorage);
  const dark = on && resolveTheme(choice, matchMedia("(prefers-color-scheme: dark)").matches) === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0D1322" : "#FF7A00");
}

export function saveTheme(c: ThemeChoice) {
  try { localStorage.setItem(THEME_KEY, c); } catch { /* navegador sem armazenamento: vale só nesta sessão */ }
  applyTheme(true);
}
