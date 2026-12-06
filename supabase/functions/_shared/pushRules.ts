/**
 * Regras do envio de push (puras, testadas com node --test).
 * Só sintaxe TypeScript apagável.
 */

/** 404/410 do serviço de push = assinatura expirada ou cancelada: apagar. */
export const isGoneStatus = (status: number) => status === 404 || status === 410;

/** "AAAA-MM-DD" de um instante no fuso informado. */
function dayIn(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * Limite de 1 push por cliente por restaurante por dia.
 * `sentAt` = horários dos avisos já enviados a esse cliente por esse restaurante;
 * o "dia" é o do fuso da loja.
 */
export function alreadySentToday(sentAt: readonly string[], now: Date, timeZone: string): boolean {
  const today = dayIn(now, timeZone);
  return sentAt.some((iso) => {
    const d = new Date(iso);
    return !Number.isNaN(d.getTime()) && dayIn(d, timeZone) === today;
  });
}

/**
 * Mensagem escrita pelo restaurante é marketing: só vai para cliente que aceitou
 * receber (marketing_opt_in) e que participa do programa da marca.
 */
export function canRestaurantMessage(c: { optIn: boolean | null | undefined; hasBalance: boolean }): boolean {
  return c.optIn === true && c.hasBalance;
}

/** Texto do usuário: só string, sem espaços nas pontas, cortado em `max`. */
export const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Só caminhos do próprio app, para o clique na notificação não levar a site externo. */
export const safePath = (v: unknown) => (typeof v === "string" && /^\/(?!\/)[\w\-./?=&%#]*$/.test(v) ? v : "/app/avisos");
