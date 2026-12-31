import type { ReactNode } from "react";
import { MessageCircle } from "lucide-react";
import { supportWhatsApp } from "@/lib/config";
import { cn } from "@/lib/format";

const TEXT = "Olá! Tenho um restaurante e quero conhecer o Stamply.";

/** Conversa com a equipe de vendas. Sem número configurado (VITE_SUPPORT_WHATSAPP), não aparece. */
export function WhatsAppLink({ className, children = "Falar no WhatsApp" }: { className?: string; children?: ReactNode }) {
  const href = supportWhatsApp(TEXT);
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl px-7 text-lg font-semibold", className)}><MessageCircle className="h-5 w-5" aria-hidden />{children}</a>;
}
