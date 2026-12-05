import { useEffect, useState } from "react";
import { Download, PlusSquare, Share, Smartphone } from "lucide-react";
import { Button } from "./ui";
import { isIOS, isStandalone } from "@/lib/push";
import { shouldShowInstallInvite } from "@/lib/prompts";
import { pushPromptWanted } from "./PushPrompt";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BIPEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as BIPEvent;
});

const DISMISS_KEY = "stamply.installInvite.dismissedAt";

/** Mantém o estado "o navegador ofereceu instalação" e "já instalado" em dia. */
function useInstallState() {
  const [can, setCan] = useState(Boolean(deferred));
  const [installed, setInstalled] = useState(isStandalone());
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      deferred = e as BIPEvent;
      setCan(true);
    };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", on);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  const prompt = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const r = await deferred.userChoice;
    deferred = null;
    setCan(false);
    if (r.outcome === "accepted") setInstalled(true);
    return r.outcome === "accepted";
  };
  return { can, installed, prompt };
}

/** Passo a passo do iPhone (Safari não tem botão de instalar). */
function IOSSteps({ forPush }: { forPush?: boolean }) {
  return (
    <ol className="mt-3 space-y-2 text-sm text-ink-600">
      <li className="flex items-start gap-2"><Share className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> No Safari, toque em <b>Compartilhar</b>.</li>
      <li className="flex items-start gap-2"><PlusSquare className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> Escolha <b>Adicionar à Tela de Início</b>.</li>
      <li className="flex items-start gap-2"><Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" /> Abra o Stamply pelo ícone{forPush ? " para receber avisos de prêmio (iPhone com iOS 16.4 ou mais novo)" : ""}.</li>
    </ol>
  );
}

/**
 * Convite de instalação (Tarefa 8): só depois do primeiro selo, um convite por vez
 * (o de avisos tem a vez) e, se recusado, volta só depois de 7 dias.
 */
export function InstallInvite() {
  const { can, installed, prompt } = useInstallState();
  const ios = isIOS();
  const [show, setShow] = useState(() =>
    shouldShowInstallInvite({
      installed: isStandalone(),
      hasStamp: localStorage.getItem("stamply.hasStamp") === "1",
      dismissedAt: localStorage.getItem(DISMISS_KEY),
      now: new Date(),
      canPrompt: Boolean(deferred),
      ios,
      pushWanted: pushPromptWanted()
    })
  );

  // o evento do Chrome pode chegar depois da tela abrir
  useEffect(() => {
    if (can && !show && !installed) {
      setShow(shouldShowInstallInvite({
        installed, hasStamp: localStorage.getItem("stamply.hasStamp") === "1", dismissedAt: localStorage.getItem(DISMISS_KEY),
        now: new Date(), canPrompt: true, ios, pushWanted: pushPromptWanted()
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [can]);

  if (!show || installed) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, new Date().toISOString());
    setShow(false);
  };

  return (
    <div className="mt-5 rounded-2xl bg-white p-4 text-ink-800 shadow-sm" role="region" aria-label="Instalar o app">
      <div className="flex gap-3">
        <Download className="mt-0.5 h-6 w-6 shrink-0 text-brand-500" />
        <div>
          <p className="font-semibold">Instale o Stamply</p>
          <p className="text-sm text-ink-500">Abra seus selos com um toque, direto da tela inicial{ios ? " e receba avisos de prêmio" : ""}.</p>
        </div>
      </div>
      {ios && !can ? <IOSSteps forPush /> : null}
      <div className="mt-3 flex gap-2">
        {can && <Button className="flex-1" onClick={async () => { if (await prompt()) setShow(false); else dismiss(); }}>Instalar</Button>}
        <Button variant="ghost" className={can ? "" : "flex-1"} onClick={dismiss}>{ios && !can ? "Entendi" : "Agora não"}</Button>
      </div>
    </div>
  );
}

/** Botão "Instalar app" (Perfil): usa o prompt nativo (Android/desktop) ou explica o passo no iPhone. */
export function InstallApp() {
  const { can, installed, prompt } = useInstallState();
  const [iosHelp, setIosHelp] = useState(false);

  if (installed) return null;

  if (isIOS())
    return (
      <div>
        <Button variant="soft" icon={<Download className="h-5 w-5" />} onClick={() => setIosHelp((v) => !v)} className="w-full">
          Instalar o app
        </Button>
        {iosHelp && <IOSSteps />}
      </div>
    );

  if (!can) return null;
  return (
    <Button variant="soft" className="w-full" icon={<Download className="h-5 w-5" />} onClick={prompt}>
      Instalar o app
    </Button>
  );
}
