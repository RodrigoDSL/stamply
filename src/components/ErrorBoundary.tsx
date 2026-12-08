import { Component, type ReactNode } from "react";

/** Se uma tela quebrar, mostra um aviso com "Recarregar" em vez de tela branca, e reporta o erro. */
export class ErrorBoundary extends Component<{ children: ReactNode; onError: (e: unknown) => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    this.props.onError(e);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-[100svh] place-items-center bg-ink-50 p-6 text-center">
        <div className="card max-w-sm p-8">
          <h1 className="text-2xl font-bold">Algo deu errado nesta tela</h1>
          <p className="mt-2 text-ink-500">Já avisamos o time. Seus selos e dados estão seguros.</p>
          <button className="mt-6 inline-flex min-h-[46px] items-center rounded-2xl bg-ink-800 px-5 font-semibold text-white" onClick={() => window.location.reload()}>
            Recarregar
          </button>
          <a className="mt-3 block text-sm font-semibold text-ink-400" href="/status">Ver status da plataforma</a>
        </div>
      </div>
    );
  }
}
