import type { ReactNode } from "react";

/** Título de bloco da página da loja: ícone, nome curto e uma frase explicando o bloco. */
export function BlockHeader({ id, icon, title, text }: { id: string; icon: ReactNode; title: string; text: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="flex items-center gap-2 text-lg font-bold">{icon} {title}</h2>
      <p className="text-sm text-ink-500">{text}</p>
    </div>
  );
}
