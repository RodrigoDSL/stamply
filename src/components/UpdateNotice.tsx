import { useEffect } from "react";
import { toast } from "sonner";
import { watchAppUpdate } from "@/lib/appUpdate";

/** Aviso com botão quando sai uma versão nova. Nunca recarrega sozinho, para não interromper um selo ou um cadastro. */
export function UpdateNotice({ reload = () => window.location.reload() }: { reload?: () => void }) {
  useEffect(
    () =>
      watchAppUpdate(() =>
        toast("Nova versão disponível", {
          id: "nova-versao",
          description: "Atualize para usar a versão mais recente.",
          duration: Infinity,
          action: { label: "Atualizar", onClick: reload },
          actionButtonStyle: { background: "#FF7A00", color: "#1F2A44", fontWeight: 600, minHeight: 36, padding: "0 14px" }
        })
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  return null;
}
