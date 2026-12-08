// Regras do WhatsApp (API oficial da Meta). Sem dependências do Deno: testável com node --test.

/** Celular brasileiro em formato internacional só com dígitos (55 + DDD + número). null se inválido. */
export function normalizePhoneBR(raw: string | null | undefined): string | null {
  let d = (raw ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = "55" + d;
  // DDD sem zero + celular (9 + 8 dígitos) ou fixo (começa de 2 a 5, 8 dígitos)
  if (!/^55[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(d)) return null;
  return d;
}

/**
 * Mensagem de modelo (template). Fora da janela de 24 h a Meta só aceita modelos aprovados.
 * O modelo deve ter 3 variáveis no corpo: {{1}} loja, {{2}} título, {{3}} mensagem.
 */
export function templatePayload(to: string, template: string, lang: string, store: string, title: string, message: string) {
  const clean = (t: string, max: number) => t.replace(/[\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim().slice(0, max);
  return {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: lang },
      components: [{
        type: "body",
        parameters: [
          { type: "text", text: clean(store, 60) },
          { type: "text", text: clean(title, 80) },
          { type: "text", text: clean(message, 700) }
        ]
      }]
    }
  };
}

export type WaStatus = { provider_id: string; status: "sent" | "delivered" | "read" | "failed"; error: string | null };

/** Extrai os avisos de status do webhook da Meta. Ignora mensagens recebidas e status desconhecidos. */
export function parseStatuses(body: unknown): WaStatus[] {
  const out: WaStatus[] = [];
  const entries = (body as { entry?: unknown[] } | null)?.entry ?? [];
  for (const e of entries as { changes?: { value?: { statuses?: unknown[] } }[] }[]) {
    for (const ch of e.changes ?? []) {
      for (const s of (ch.value?.statuses ?? []) as { id?: string; status?: string; errors?: { title?: string; code?: number }[] }[]) {
        if (!s.id || !["sent", "delivered", "read", "failed"].includes(s.status ?? "")) continue;
        const err = s.errors?.[0];
        out.push({ provider_id: s.id, status: s.status as WaStatus["status"], error: err ? `${err.code ?? ""} ${err.title ?? ""}`.trim() : null });
      }
    }
  }
  return out;
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Confere o cabeçalho X-Hub-Signature-256 (HMAC-SHA256 do corpo com o App Secret). */
export async function validSignature(secret: string, rawBody: string, header: string | null): Promise<boolean> {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const got = header.slice(7).toLowerCase();
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** Quantas mensagens cabem no teto do mês. */
export function fitInBudget(capCents: number, spentCents: number, priceCents: number): number {
  if (priceCents <= 0) return 0;
  return Math.max(0, Math.floor((capCents - spentCents) / priceCents));
}
