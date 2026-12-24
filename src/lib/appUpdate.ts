const CHECK_MS = 60 * 60 * 1000;

type Sw = Pick<ServiceWorkerContainer, "controller" | "getRegistration" | "addEventListener" | "removeEventListener">;

/**
 * Avisa quando uma versão nova do app assume o controle desta página.
 * O service worker (autoUpdate) baixa e ativa a versão nova sozinho, mas a tela já aberta continua na antiga até recarregar.
 * Também procura versão nova ao voltar para a aba e de hora em hora: o caixa costuma ficar aberto o dia todo.
 */
export function watchAppUpdate(onReady: () => void, sw: Sw | undefined = navigator.serviceWorker) {
  if (!sw) return () => undefined;
  // sem controlador = primeira visita: a troca é só a instalação, não uma atualização
  let controlled = !!sw.controller;
  const changed = () => {
    if (controlled) onReady();
    controlled = true;
  };
  // sem internet a busca falha; a próxima tentativa resolve
  const check = () => void sw.getRegistration().then((r) => r?.update()).catch(() => undefined);
  const visible = () => document.visibilityState === "visible" && check();
  sw.addEventListener("controllerchange", changed);
  document.addEventListener("visibilitychange", visible);
  const timer = setInterval(check, CHECK_MS);
  return () => {
    sw.removeEventListener("controllerchange", changed);
    document.removeEventListener("visibilitychange", visible);
    clearInterval(timer);
  };
}
