import { useEffect } from "react";
import { audienceOf, SITES } from "@/lib/site";

/** Título e descrição da aba conforme o site aberto (cliente ou parceiro). */
export function useSiteMeta(pathname: string) {
  const { title, description } = SITES[audienceOf(pathname)];
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [title, description]);
}
