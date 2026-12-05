/**
 * Regras dos convites do app (puras, testadas com node --test).
 * Só sintaxe TypeScript apagável.
 */

export type PushEnv = {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: "default" | "granted" | "denied";
  ios: boolean;
  standalone: boolean;
  vapidKey: string;
};

/**
 * - "ask": pode mostrar o convite e pedir permissão;
 * - "granted": já permitido, só garantir a assinatura;
 * - "denied": o cliente negou; nunca perguntar de novo (o navegador também não deixaria);
 * - "install-first": iPhone fora do app instalado (Web Push só funciona instalado, iOS 16.4+);
 * - "unsupported": navegador sem suporte ou app sem chave pública VAPID.
 */
export type PushAvailability = "ask" | "granted" | "denied" | "install-first" | "unsupported";

export function pushAvailability(e: PushEnv): PushAvailability {
  if (e.ios && !e.standalone) return "install-first";
  if (!e.hasServiceWorker || !e.hasPushManager || !e.hasNotification || !e.vapidKey) return "unsupported";
  if (e.permission === "denied") return "denied";
  if (e.permission === "granted") return "granted";
  return "ask";
}

const WEEK_MS = 7 * 24 * 3600 * 1000;

/** Recusou o convite há menos de 7 dias? Data inválida ou no futuro não bloqueia. */
export function dismissedRecently(dismissedAt: string | null, now: Date, ms = WEEK_MS): boolean {
  if (!dismissedAt) return false;
  const t = new Date(dismissedAt).getTime();
  if (Number.isNaN(t)) return false;
  const age = now.getTime() - t;
  return age >= 0 && age < ms;
}

export type InstallInviteState = {
  installed: boolean;
  hasStamp: boolean;
  dismissedAt: string | null;
  now: Date;
  /** o navegador ofereceu beforeinstallprompt (Chrome/Android) */
  canPrompt: boolean;
  ios: boolean;
  /** o convite de avisos vai aparecer: ele tem a vez, um convite por vez */
  pushWanted: boolean;
};

/** Convite de instalação: depois do primeiro selo, no máximo uma vez por semana se recusado. */
export function shouldShowInstallInvite(s: InstallInviteState): boolean {
  if (s.installed || !s.hasStamp || s.pushWanted) return false;
  if (dismissedRecently(s.dismissedAt, s.now)) return false;
  return s.canPrompt || s.ios;
}
