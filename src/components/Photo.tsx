import { useState, type ReactNode } from "react";
import { cn } from "@/lib/format";

/**
 * Foto com fallback: sem URL, ou se a imagem falhar, mostra um bloco
 * com cor da marca e o conteúdo de `fallback` (iniciais ou ícone).
 */
export function Photo({
  src,
  alt,
  color = "#FF7A00",
  className,
  fallback,
}: {
  src?: string | null;
  alt: string;
  color?: string;
  className?: string;
  fallback?: ReactNode;
}) {
  // guarda QUAL endereço falhou: trocar a foto tenta de novo
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn("grid h-full w-full place-items-center text-white", className)}
        style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}
      >
        {fallback}
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} className={cn("h-full w-full object-cover", className)} />;
}
