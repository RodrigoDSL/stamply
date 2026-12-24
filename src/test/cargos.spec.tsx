import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// conta do DONO aberta no aparelho do balcão, com PIN ligado
const m = vi.hoisted(() => ({ role: "restaurant", staff: null as string | null, signIn: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/components/BillingBanner", () => ({ BillingBanner: () => null }));
vi.mock("@/components/StoreNotices", () => ({ NoticesBell: () => null }));
vi.mock("@/lib/supabase", () => {
  const rpc = async (fn: string) => fn === "counter_people_list" ? [{ id: "p1", name: "Bruna", role: "cashier", locked: false }]
    : fn === "my_staff_role" ? m.staff : fn === "my_owned_restaurant_id" || fn === "my_staff_restaurant_id" ? "r1" : fn === "my_units" ? [] : { ok: true };
  return {
    rpc,
    supabase: {
      rpc: async (fn: string) => ({ data: await rpc(fn), error: null }),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "u1", email: "dono@teste.invalid" } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithPassword: m.signIn, signOut: async () => {}
      },
      from: (t: string) => ({ select: () => ({ eq: () => Object.assign(Promise.resolve({ data: t === "user_roles" ? [{ role: m.role }] : [], error: null }), { maybeSingle: async () => ({ data: t === "restaurants" ? { id: "r1", name: "Loja A" } : null }) }) }) })
    }
  };
});

import { AuthProvider } from "@/auth/AuthProvider";
import { RequireRole } from "@/auth/guards";
import { RestaurantLayout } from "@/layouts/RestaurantLayout";
import { pinStore, setCounterSession, setPinStore } from "@/lib/counter";
import type { Cargo } from "@/lib/access";

const enter = (role?: Cargo) => setCounterSession({ id: "p1", name: "Bruna", token: "t", expires_at: new Date(Date.now() + 3600_000).toISOString(), store: "r1", role });
const app = (path: string) => render(
  <AuthProvider><MemoryRouter initialEntries={[path]}><Routes>
    <Route element={<RequireRole role="restaurant" />}><Route element={<RestaurantLayout />}>
      <Route path="/restaurant" element={<p>tela inicio</p>} />
      <Route path="/restaurant/clientes" element={<p>tela clientes</p>} />
      <Route path="/restaurant/caixa" element={<p>tela balcão</p>} />
    </Route></Route>
  </Routes></MemoryRouter></AuthProvider>
);
const tool = (name: string) => screen.queryAllByRole("link", { name }).length;

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); m.role = "restaurant"; m.staff = null; m.signIn.mockReset(); setPinStore("r1"); });

describe("Tela por cargo", () => {
  it("com PIN e ninguém identificado, nenhuma ferramenta aparece, nem pelo endereço", async () => {
    app("/restaurant/clientes");
    expect(await screen.findByText("Quem está no caixa?")).toBeTruthy();
    expect(screen.queryByText("tela clientes")).toBeNull();
    for (const t of ["Clientes", "Campanhas", "Dar selos"]) expect(tool(t), t).toBe(0);
  });

  it.each([["cashier" as Cargo], [undefined]])("atendente (%s) fica só com o balcão", async (cargo) => {
    enter(cargo);
    app("/restaurant/clientes");
    expect(await screen.findByText("tela balcão")).toBeTruthy();
    expect(tool("Dar selos")).toBeGreaterThan(0);
    for (const t of ["Início", "Clientes", "Campanhas", "Equipe", "Configurações"]) expect(tool(t), t).toBe(0);
    expect(screen.queryByRole("button", { name: "Sair" })).toBeNull();
  });

  it("gerente com PIN abre o painel; ao trocar de pessoa, o painel some", async () => {
    enter("manager");
    app("/restaurant/clientes");
    expect(await screen.findByText("tela clientes")).toBeTruthy();
    expect(tool("Campanhas")).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "Trocar pessoa" }));
    expect(await screen.findByText("Quem está no caixa?")).toBeTruthy();
    expect(screen.queryByText("tela clientes")).toBeNull();
    expect(tool("Campanhas")).toBe(0);
  });

  it("em conta de atendente, o PIN de gerente não abre o painel", async () => {
    m.role = "staff"; m.staff = "cashier";
    enter("manager");
    app("/restaurant/clientes");
    expect(await screen.findByText("tela balcão")).toBeTruthy();
    expect(tool("Campanhas")).toBe(0);
  });

  it("PIN de outra loja não vale aqui", async () => {
    enter("manager");
    act(() => sessionStorage.setItem("stamply.counter.person", sessionStorage.getItem("stamply.counter.person")!.replace('"store":"r1"', '"store":"r2"')));
    app("/restaurant/clientes");
    expect(await screen.findByText("Quem está no caixa?")).toBeTruthy();
  });

  it("parar de pedir PIN exige a senha da conta", async () => {
    m.signIn.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } }).mockResolvedValueOnce({ error: null });
    app("/restaurant/caixa");
    await userEvent.click(await screen.findByRole("button", { name: "Parar de pedir PIN neste aparelho" }));
    await userEvent.type(await screen.findByLabelText("Senha da conta"), "errada");
    await userEvent.click(screen.getByRole("button", { name: "Parar de pedir PIN" }));
    expect(await screen.findByText("Senha incorreta.")).toBeTruthy();
    expect(pinStore()).toBe("r1");
    await userEvent.type(screen.getByLabelText("Senha da conta"), "certa");
    await userEvent.click(screen.getByRole("button", { name: "Parar de pedir PIN" }));
    await waitFor(() => expect(pinStore()).toBeNull());
    expect(tool("Campanhas")).toBeGreaterThan(0);
  });
});
