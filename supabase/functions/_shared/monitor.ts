// Monitoramento: grava erros das funções em app_errors e decide quando alertar o time.
// Sem dependências do Deno para poder ser testado com node --test.

export type ErrorRow = { source: "function" | "job"; where_: string; message: string; detail: string | null };

/** Monta a linha de erro sem vazar dados longos. */
export function errorRow(where: string, e: unknown, source: "function" | "job" = "function"): ErrorRow {
  const err = e as { message?: unknown; stack?: unknown; code?: unknown } | null;
  const message = typeof err?.message === "string" && err.message ? err.message : String(e ?? "Erro desconhecido");
  const detail = typeof err?.stack === "string" ? err.stack : err?.code ? `code ${String(err.code)}` : null;
  return { source, where_: where.slice(0, 200), message: message.slice(0, 500), detail: detail ? detail.slice(0, 4000) : null };
}

type Inserter = { from: (t: string) => { insert: (row: unknown) => PromiseLike<{ error: unknown }> } };

/** Registra o erro; nunca lança (monitoramento não pode derrubar a função). */
export async function reportError(admin: Inserter, where: string, e: unknown, source: "function" | "job" = "function"): Promise<void> {
  try {
    const { error } = await admin.from("app_errors").insert(errorRow(where, e, source));
    if (error) console.error("monitor insert", error);
  } catch (x) {
    console.error("monitor", x);
  }
}

export type Digest = { source: string; where_: string | null; message: string; total: number; last_at: string }[];
export type Status = { status: string; daily_jobs: { state: string }; errors: { last_24h: number } };

/** Alerta quando a plataforma não está operacional ou quando houve 20+ erros no dia. */
export function shouldAlert(s: Status, threshold = 20): boolean {
  return s.status !== "operational" || s.errors.last_24h >= threshold;
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function alertHtml(s: Status, digest: Digest, appUrl: string): string {
  const rows = digest
    .map((d) => `<tr><td>${d.total}×</td><td>${esc(d.source)}</td><td>${esc(d.where_ ?? "")}</td><td>${esc(d.message)}</td></tr>`)
    .join("");
  return `<h2>Stamply: status ${esc(s.status)}</h2>
<p>Rodada diária: ${esc(s.daily_jobs.state)} · Erros nas últimas 24 h: ${s.errors.last_24h}</p>
${rows ? `<table cellpadding="6" border="1" style="border-collapse:collapse;font-family:sans-serif;font-size:13px">${rows}</table>` : ""}
<p><a href="${esc(appUrl)}/status">Ver página de status</a></p>`;
}
