import { useEffect } from "react";
import { audienceOf, SITES } from "@/lib/site";

/** Título, descrição e app instalável conforme o site aberto (cliente ou parceiro). */
export function useSiteMeta(pathname: string) {
  const { title, description, manifest, appName } = SITES[audienceOf(pathname)];
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
    // cada site instala o próprio app: o da loja abre no painel
    document.querySelector('link[rel="manifest"]')?.setAttribute("href", manifest);
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute("content", appName);
  }, [title, description, manifest, appName]);
}
