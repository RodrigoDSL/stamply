import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { CameraOff } from "lucide-react";
import { cn } from "@/lib/format";

/**
 * Leitor de QR dentro do app (câmera traseira). Para sozinho ao ler um código
 * e chama onResult uma única vez; o pai decide se reinicia (prop `active`).
 */
export function QRScanner({ onResult, active = true, className }: { onResult: (text: string) => void; active?: boolean; className?: string }) {
  const rawId = useId();
  const id = "qr-" + rawId.replace(/[^a-zA-Z0-9]/g, "");
  const scanner = useRef<Html5Qrcode | null>(null);
  const done = useRef(false);
  const cb = useRef(onResult);
  cb.current = onResult;
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!active) return;
    done.current = false;
    setError(null);
    const s = new Html5Qrcode(id, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false });
    scanner.current = s;
    let cancelled = false;

    s.start(
      { facingMode: "environment" },
      { fps: 12, qrbox: (w, h) => { const m = Math.max(50, Math.floor(Math.min(w, h) * 0.72)); return { width: m, height: m }; }, aspectRatio: 1 },
      (text) => {
        if (done.current) return;
        done.current = true;
        if (navigator.vibrate) navigator.vibrate(60);
        s.stop().catch(() => undefined).finally(() => cb.current(text));
      },
      () => undefined
    )
      .then(() => {
        if (!cancelled) return setReady(true);
        // saiu da tela enquanto a câmera abria: desliga a câmera
        return s.stop();
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const m = String((e as Error)?.message ?? e);
        setError(
          /NotAllowed|Permission/i.test(m)
            ? "Permita o acesso à câmera nas configurações do navegador para escanear."
            : /NotFound|Requested device not found/i.test(m)
            ? "Nenhuma câmera encontrada neste aparelho."
            : /secure|https/i.test(m)
            ? "A câmera só funciona em endereço seguro (https)."
            : "Não foi possível abrir a câmera. Digite o código abaixo."
        );
      });

    return () => {
      cancelled = true;
      setReady(false);
      if (s.isScanning) s.stop().catch(() => undefined).finally(() => s.clear());
      else
        try {
          s.clear();
        } catch {
          /* já limpo */
        }
    };
  }, [active, id]);

  return (
    <div className={cn("relative overflow-hidden rounded-[28px] bg-ink-950", className)}>
      <div id={id} className="aspect-square w-full [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover" />
      {!error && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="relative aspect-square w-[72%]" style={{ ["--h" as string]: "100%" }}>
            {(["top-0 left-0 border-t-4 border-l-4 rounded-tl-3xl", "top-0 right-0 border-t-4 border-r-4 rounded-tr-3xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl"] as const).map((c) => (
              <span key={c} className={cn("absolute h-10 w-10 border-brand-500", c)} />
            ))}
            {ready && <span className="absolute inset-x-3 top-0 h-1 animate-scan rounded-full bg-brand-500 shadow-[0_0_18px_4px_rgba(255,122,0,.6)]" />}
          </div>
        </div>
      )}
      {!ready && !error && <p className="absolute inset-x-0 bottom-5 text-center text-sm text-white/70">Abrindo a câmera…</p>}
      {error && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-white">
          <div>
            <CameraOff className="mx-auto mb-3 h-10 w-10 text-brand-400" />
            <p className="text-sm text-white/85">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
