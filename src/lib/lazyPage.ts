import { lazy, type ComponentType } from "react";
import { reloadOnce } from "./reloadOnce";

/**
 * React.lazy que sobrevive a uma publicação nova: quem estava com o app aberto pede um arquivo que
 * não existe mais. Recarrega a página uma vez e pega a versão atual; se falhar de novo, mostra o erro.
 */
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((e: unknown) => {
      if (!reloadOnce(window)) throw e;
      return new Promise<never>(() => undefined); // mantém o carregando até a página recarregar
    })
  );
}
