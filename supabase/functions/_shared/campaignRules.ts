/** Regras puras do envio de campanha por e-mail (testadas com node --test). */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

export type AudienceRow = { email: string | null; marketing_opt_in: boolean | null };

/** Só recebe e-mail quem tem endereço e aceitou marketing (opt-in explícito). */
export function emailRecipients<T extends AudienceRow>(audience: readonly T[] | null | undefined): (T & { email: string })[] {
  return (audience ?? []).filter((a): a is T & { email: string } => !!a.email && a.marketing_opt_in === true);
}

/** Divide em lotes (o Resend aceita até 100 por chamada de batch). */
export function chunk<T>(items: readonly T[], size = 100): T[][] {
  if (size < 1) throw new Error("size deve ser >= 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Corpo HTML do e-mail; todo texto vindo do restaurante é escapado. */
export function campaignHtml(store: string, title: string, message: string, appUrl: string): string {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F2F4F8;font-family:Inter,Arial,sans-serif;color:#1F2A44">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:24px;overflow:hidden">
    <tr><td style="background:#FF7A00;color:#fff;padding:24px 28px;font-size:20px;font-weight:800">${esc(store)}</td></tr>
    <tr><td style="padding:28px;border-bottom:2px dashed #E3E7EF"><h1 style="margin:0 0 12px;font-size:22px">${esc(title)}</h1>
      <p style="margin:0;font-size:16px;line-height:1.55;white-space:pre-line">${esc(message)}</p></td></tr>
    <tr><td style="padding:20px 28px"><a href="${esc(appUrl)}" style="display:inline-block;background:#1F2A44;color:#fff;text-decoration:none;padding:12px 20px;border-radius:14px;font-weight:600">Abrir o Stamply</a>
      <p style="font-size:12px;color:#6A7792;margin:16px 0 0">Você recebe este e-mail porque aceitou ofertas das lojas onde junta selos. Para parar, desative em Perfil no app.</p></td></tr>
  </table></td></tr></table></body></html>`;
}

export type DeliveryRow = {
  campaign_id: string;
  customer_id: string;
  channel: "email";
  status: "sent" | "failed";
  provider_id: string | null;
  error: string | null;
};

/**
 * Linhas de status de um lote enviado ao Resend. A resposta do batch traz
 * `data: [{ id }]` na mesma ordem dos e-mails; lote recusado marca todos como falha.
 */
export function deliveryRows(
  campaignId: string,
  group: readonly { customer_id: string }[],
  ok: boolean,
  payload: unknown,
  error: string | null
): DeliveryRow[] {
  const ids = ok && payload && Array.isArray((payload as { data?: unknown }).data)
    ? ((payload as { data: { id?: string }[] }).data)
    : [];
  return group.map((g, i) => ({
    campaign_id: campaignId,
    customer_id: g.customer_id,
    channel: "email",
    status: ok ? "sent" : "failed",
    provider_id: ok ? (ids[i]?.id ?? null) : null,
    error: ok ? null : (error ?? "falha no envio")
  }));
}
