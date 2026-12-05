import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { Button } from "./ui";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BIPEvent | null = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e as BIPEvent;
});

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Botão "Instalar app": usa o prompt nativo (Android/desktop) ou explica o passo no iPhone. */
export function InstallApp() {
  const [can, setCan] = useState(Boolean(deferred));
  const [installed, setInstalled] = useState(isStandalone());
  const [iosHelp, setIosHelp] = useState(false);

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

  if (installed) return null;

  if (isIOS())
    return (
      <div>
        <Button variant="soft" icon={<Download className="h-5 w-5" />} onClick={() => setIosHelp((v) => !v)} className="w-full">
          Instalar o app
        </Button>
        {iosHelp && (
          <p className="mt-3 flex items-start gap-2 text-sm text-ink-500">
            <Share className="mt-0.5 h-4 w-4 shrink-0" /> No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.
          </p>
        )}
      </div>
    );

  if (!can) return null;
  return (
    <Button
      variant="soft"
      className="w-full"
      icon={<Download className="h-5 w-5" />}
      onClick={async () => {
        if (!deferred) return;
        await deferred.prompt();
        const r = await deferred.userChoice;
        if (r.outcome === "accepted") setInstalled(true);
        deferred = null;
        setCan(false);
      }}
    >
      Instalar o app
    </Button>
  );
}
