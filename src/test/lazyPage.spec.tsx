import { Suspense } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ reloadOnce: vi.fn() }));
vi.mock("@/lib/reloadOnce", () => ({ reloadOnce: m.reloadOnce }));
import { lazyPage } from "@/lib/lazyPage";
import { ErrorBoundary } from "@/components/ErrorBoundary";

afterEach(() => vi.restoreAllMocks());
const show = () => {
  const Page = lazyPage(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module: /assets/x.js")));
  const onError = vi.fn();
  render(<ErrorBoundary onError={onError}><Suspense fallback={<p>Carregando</p>}><Page /></Suspense></ErrorBoundary>);
  return onError;
};

it("arquivo sumiu depois de publicar: recarrega sem mostrar erro", async () => {
  m.reloadOnce.mockReturnValue(true);
  const onError = show();
  await waitFor(() => expect(m.reloadOnce).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.getByText("Carregando")).toBeTruthy();
  expect(onError).not.toHaveBeenCalled();
});

it("se já recarregou e continua falhando, mostra o aviso", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  m.reloadOnce.mockReturnValue(false);
  show();
  await waitFor(() => expect(screen.getByText("Algo deu errado nesta tela")).toBeTruthy());
});
