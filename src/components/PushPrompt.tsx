import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { currentPushAvailability, ensurePushKey, subscribeToPush } from "@/lib/push";
import { dismissedRecently } from "@/lib/prompts";
import { techError } from "@/lib/errors";
import { Button } from "./ui";

const DISMISS_KEY = "stamply.pushPrompt.dismissedAt";

/** O convite de push deve aparecer agora? (usado também para não empilhar com o convite de instalação) */
export function pushPromptWanted(now = new Date()): boolean {
  return currentPushAvailability() === "ask" && !dismissedRecently(localStorage.getItem(DISMISS_KEY), now);
}

/**
 * Convite contextual para ativar avisos (depois de ganhar selos e na tela Avisos, nunca no login).
 * - já permitido: só garante a assinatura, sem mostrar nada;
 * - negado, sem suporte ou iPhone fora do app: não mostra nada (nunca pergunta em loop).
 */
export function PushPrompt({ customerId, onDone }: { customerId: string; onDone?: () => void }) {
  const [visible, setVisible] = useState(() => pushPromptWanted());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    ensurePushKey().then(() => {
      if (!alive) return;
      setVisible(pushPromptWanted());
      if (currentPushAvailability() === "granted") subscribeToPush(customerId).catch(() => undefined);
    });
    return () => { alive = false; };
  }, [customerId]);

  if (!visible) return null;

  const close = () => {
    setVisible(false);
    onDone?.();
  };

  const enable = async () => {
    setBusy(true);
    try {
      const r = await subscribeToPush(customerId);
      if (r === "subscribed") toast.success("Avisos ativados. Vamos te avisar quando tiver prêmio.");
      else if (r === "denied") toast("Tudo bem. Você pode ativar depois nas configurações do navegador.");
      close();
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 rounded-2xl bg-surface p-4 text-fg shadow-sm" role="region" aria-label="Ativar avisos">
      <div className="flex gap-3">
        <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-brand-500" />
        <div>
          <p className="font-semibold">Quer saber quando tiver prêmio?</p>
          <p className="text-sm text-muted">Avisamos no celular sobre seus prêmios e, se você aceitou, as ofertas das lojas. No máximo um aviso por loja por dia.</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" loading={busy} onClick={enable}>Ativar avisos</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { localStorage.setItem(DISMISS_KEY, new Date().toISOString()); close(); }}>Agora não</Button>
      </div>
    </div>
  );
}
