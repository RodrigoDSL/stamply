/**
 * Push no celular (Web Push) do lado do app.
 * Só a chave PÚBLICA VAPID chega aqui: do VITE_VAPID_PUBLIC_KEY ou, sem ele, da função send-push.
 * A privada vive nos secrets do Supabase.
 */
import { supabase } from "@/lib/supabase";
import { pushAvailability, type PushAvailability } from "@/lib/prompts";

const KEY_CACHE = "stamply.pushKey";
const fromEnv = ((import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? "").trim();
const vapidPublic = () => fromEnv || (localStorage.getItem(KEY_CACHE) ?? "");
let asked: Promise<void> | null = null;

/** Busca a chave pública uma vez por abertura do app (só com login). Falha = sem convite, nunca um erro na tela. */
export function ensurePushKey(): Promise<void> {
  if (fromEnv) return Promise.resolve();
  asked ??= supabase.functions.invoke("send-push", { body: { action: "key" } })
    .then(({ data }) => {
      const k = (data as { public_key?: unknown } | null)?.public_key;
      if (typeof k === "string" && /^B[\w-]{86}$/.test(k)) localStorage.setItem(KEY_CACHE, k);
      else asked = null;
    })
    .catch(() => { asked = null; });
  return asked;
}

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** Situação do push neste aparelho (sem pedir nada ao cliente). */
export function currentPushAvailability(): PushAvailability {
  const hasNotification = "Notification" in window;
  return pushAvailability({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification,
    permission: hasNotification ? Notification.permission : "default",
    ios: isIOS(),
    standalone: isStandalone(),
    vapidKey: vapidPublic()
  });
}

function keyBytes(b64url: string) {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/**
 * Pede permissão (se ainda não decidida), assina o push e salva em push_subscriptions.
 * Nunca pergunta de novo quem já negou.
 */
export async function subscribeToPush(customerId: string): Promise<"subscribed" | "denied" | "unsupported"> {
  const av = currentPushAvailability();
  if (av === "denied") return "denied";
  if (av === "unsupported" || av === "install-first") return "unsupported";

  if (av === "ask") {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "denied";
  }

  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublic()) }));
  const j = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return "unsupported";

  const { error } = await supabase.from("push_subscriptions").upsert(
    { customer_id: customerId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, last_used_at: new Date().toISOString() },
    { onConflict: "endpoint" }
  );
  if (error) throw error;
  return "subscribed";
}

/** Depois de um selo que libera prêmio: pede ao servidor o aviso (ele confere o saldo e aplica o limite diário). */
export async function notifyRewardUnlocked(customerId: string, restaurantId: string) {
  try {
    await supabase.functions.invoke("send-push", { body: { customer_id: customerId, restaurant_id: restaurantId } });
  } catch {
    // o aviso é um extra: falha aqui nunca atrapalha a tela de selo
  }
}
