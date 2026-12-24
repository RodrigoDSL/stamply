import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { functions: { invoke: m.invoke } } }));

const KEY = "B" + "a".repeat(86);

beforeEach(() => {
  vi.resetModules();
  m.invoke.mockReset();
  localStorage.clear();
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "default" });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {} });
});
const show = async () => {
  const { PushPrompt } = await import("@/components/PushPrompt");
  render(<PushPrompt customerId="c1" />);
};

it("busca a chave na função e mostra o convite", async () => {
  m.invoke.mockResolvedValue({ data: { ok: true, public_key: KEY }, error: null });
  await show();
  expect(await screen.findByRole("button", { name: "Ativar avisos" })).toBeTruthy();
  expect(m.invoke).toHaveBeenCalledWith("send-push", { body: { action: "key" } });
});

it("função sem a chave (ou fora do ar): nenhum convite e nenhum erro", async () => {
  m.invoke.mockResolvedValue({ data: null, error: { message: "non-2xx" } });
  await show();
  await waitFor(() => expect(m.invoke).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByRole("button", { name: "Ativar avisos" })).toBeNull();
});
