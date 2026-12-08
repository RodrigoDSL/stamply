/** Monitoramento no navegador: decide quais erros reportar. Funções puras + instalação. */

export type ClientError = { message: string; detail: string | null; where: string };

// ruídos comuns que não são falha do Stamply (extensões, rede caindo, aba fechando)
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /Load failed$/i, /NetworkError when attempting/i, /Failed to fetch$/i, /AbortError/i];

export function isNoise(message: string, detail?: string | null): boolean {
  return !message.trim() || NOISE.some((r) => r.test(message) || (detail ? /(chrome|moz)-extension:\/\//.test(detail) : false));
}

export function toClientError(e: unknown, where: string): ClientError {
  const err = e as { message?: unknown; stack?: unknown } | null;
  const message = typeof err?.message === "string" ? err.message : typeof e === "string" ? e : "Erro desconhecido";
  const detail = typeof err?.stack === "string" ? err.stack : null;
  // o caminho sem query string: códigos de QR e tokens não vão para o log
  return { message: message.slice(0, 500), detail: detail ? detail.slice(0, 4000) : null, where: where.split(/[?#]/)[0].replace(/\/r\/[^/]+/, "/r/:token").slice(0, 200) };
}

/** Guarda quais mensagens já foram enviadas nesta sessão e o total, para não repetir nem inundar. */
export function makeGate(max = 10) {
  const seen = new Set<string>();
  return (message: string): boolean => {
    if (seen.size >= max || seen.has(message)) return false;
    seen.add(message);
    return true;
  };
}

export function installErrorReporting(send: (e: ClientError) => Promise<unknown>): (e: unknown) => void {
  const gate = makeGate();
  const report = (e: unknown) => {
    const ce = toClientError(e, window.location.pathname);
    if (isNoise(ce.message, ce.detail) || !gate(ce.message)) return;
    send(ce).catch(() => undefined);
  };
  window.addEventListener("error", (ev) => report(ev.error ?? ev.message));
  window.addEventListener("unhandledrejection", (ev) => report(ev.reason));
  return report;
}
