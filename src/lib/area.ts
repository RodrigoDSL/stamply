import { useEffect } from "react";

/** Liga a paleta do Portal do Parceiro (classe area-partner no <html>) enquanto a tela estiver aberta. */
export function usePartnerArea(on = true) {
  useEffect(() => {
    if (!on) return;
    const el = document.documentElement;
    el.classList.add("area-partner");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0D1322");
    return () => el.classList.remove("area-partner");
  }, [on]);
}
