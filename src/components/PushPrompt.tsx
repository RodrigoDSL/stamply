import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { currentPushAvailability, subscribeToPush } from "@/lib/push";
import { dismissedRecently } from "@/lib/prompts";
import { techError } from "@/lib/errors";
import { Button } from "./ui";

const DISMISS_KEY = "stamply.pushPrompt.dismissedAt";

/** O convite de push deve aparecer agora? (usado também para não empilhar com o convite de instalação) */
export function pushPromptWanted(now = new Date()): boolean {
  return currentPushAvailability() === "ask" && !dismissedRecently(localStorage.getItem(DISMISS_KEY), now);
}

/**
 * Convite contextual para ativar avisos (mostrado depois de ganhar selos, nunca no login).
 * - já permitido: só garante a assinatura, sem mostrar nada;
 * - negado, sem suporte ou iPhone fora do app: não mostra nada (nunca pergunta em loop).
 */
export function PushPrompt({ customerId, onDone }: { customerId: string; onDone?: () => void }) {
  const [visible, setVisible] = useState(() => pushPromptWanted());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (currentPushAvailability() === "granted") subscribeToPush(customerId).catch(() => undefined);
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
    <div className="mt-5 rounded-2xl bg-white p-4 text-ink-800 shadow-sm" role="region" aria-label="Ativar avisos">
      <div className="flex gap-3">
        <BellRing className="mt-0.5 h-6 w-6 shrink-0 text-brand-500" />
        <div>
          <p className="font-semibold">Quer saber quando tiver prêmio?</p>
          <p className="text-sm text-ink-500">Avisamos no celular quando você puder resgatar. No máximo um aviso por loja por dia.</p>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" loading={busy} onClick={enable}>Ativar avisos</Button>
        <Button variant="ghost" disabled={busy} onClick={() => { localStorage.setItem(DISMISS_KEY, new Date().toISOString()); close(); }}>Agora não</Button>
      </div>
    </div>
  );
}
