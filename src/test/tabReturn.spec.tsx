import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Supabase falso: guarda o ouvinte de auth para simular o que a biblioteca faz ao voltar para a aba
const m = vi.hoisted(() => ({ listener: null as null | ((e: string, s: unknown) => void) }));
const session = { user: { id: "u1" }, access_token: "x", expires_at: 9999999999 };
vi.mock("@/lib/supabase", () => {
  const q: any = new Proxy(function () {}, {
    get: (_t, k) => (k === "then" ? (res: any) => res({ data: k === "then" ? [{ role: "customer" }] : null, error: null }) : q),
    apply: () => q
  });
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session } }),
        onAuthStateChange: (cb: any) => { m.listener = cb; return { data: { subscription: { unsubscribe() {} } } }; },
        signOut: async () => {}
      },
      from: () => q,
      rpc: () => q
    }
  };
});

import { AuthProvider } from "@/auth/AuthProvider";
import { RequireRole } from "@/auth/guards";

function Form() {
  return <input aria-label="Mensagem" />;
}

describe("voltar para a aba", () => {
  it("não desmonta a tela nem apaga o que foi digitado (Supabase emite SIGNED_IN ao voltar)", async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app"]}>
          <Routes><Route element={<RequireRole role="customer" />}><Route path="/app" element={<Form />} /></Route></Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    const box = await screen.findByRole("textbox", { name: "Mensagem" });
    await userEvent.type(box, "Olá, quero saber do prêmio");

    // o que o auth-js faz em _recoverAndRefresh quando a aba volta a ficar visível
    act(() => { m.listener!("SIGNED_IN", { ...session }); });
    // logo depois do evento a tela ainda precisa estar lá (sem carregador de tela cheia)
    expect(screen.queryByRole("textbox", { name: "Mensagem" })).toBe(box);
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });

    const again = screen.getByRole("textbox", { name: "Mensagem" }) as HTMLInputElement;
    expect(again).toBe(box);
    expect(again.value).toBe("Olá, quero saber do prêmio");
  });
});

describe("troca de conta", () => {
  it("outra pessoa entrando ainda recarrega papel e perfil (com carregador)", async () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/app"]}>
          <Routes><Route element={<RequireRole role="customer" />}><Route path="/app" element={<Form />} /></Route></Routes>
        </MemoryRouter>
      </AuthProvider>
    );
    await screen.findByRole("textbox", { name: "Mensagem" });
    act(() => { m.listener!("SIGNED_IN", { ...session, user: { id: "u2" } }); });
    expect(screen.queryByRole("textbox", { name: "Mensagem" })).toBeNull();
    expect(await screen.findByRole("textbox", { name: "Mensagem" })).toBeTruthy();
  });
});
