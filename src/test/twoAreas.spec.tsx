import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Supabase falso: papéis da conta e papel na equipe configuráveis
const m = vi.hoisted(() => ({ roles: [] as string[], staff: null as string | null, units: [] as unknown[], calls: [] as string[] }));
vi.mock("@/lib/supabase", () => {
  const rpc = async (fn: string) => {
    m.calls.push(fn);
    if (fn === "use_as_customer") m.roles.push("customer");
    if (fn === "my_units") return m.units;
    if (fn === "my_staff_role") return m.staff;
    if (fn === "my_staff_restaurant_id") return m.staff ? "r1" : null;
    return { ok: true };
  };
  return {
    rpc,
    supabase: {
      rpc: async (fn: string) => ({ data: await rpc(fn), error: null }),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signOut: async () => {}
      },
      from: (t: string) => ({ select: () => ({ eq: () => Object.assign(Promise.resolve({ data: t === "user_roles" ? m.roles.map((role) => ({ role })) : [], error: null }), { maybeSingle: async () => ({ data: t === "restaurants" ? { id: "r1", name: "Loja A" } : null }) }) }) })
    }
  };
});

import { AuthProvider } from "@/auth/AuthProvider";
import { RequireRole } from "@/auth/guards";
import { MyStampsLink, StorePanelLink } from "@/components/AreaLinks";
import { UnitSwitcher } from "@/components/UnitSwitcher";
import { setPinStore } from "@/lib/counter";

const app = (path: string) => render(
  <AuthProvider>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<RequireRole role="customer" />}><Route path="/app" element={<><p>meus cartões</p><StorePanelLink /></>} /></Route>
        <Route element={<RequireRole role="restaurant" />}><Route path="/restaurant/qr-venda" element={<><p>caixa</p><MyStampsLink /><UnitSwitcher /></>} /></Route>
        <Route path="/login" element={<p>login</p>} />
      </Routes>
    </MemoryRouter>
  </AuthProvider>
);

beforeEach(() => { localStorage.clear(); m.roles = ["staff"]; m.staff = "cashier"; m.units = []; m.calls = []; });

describe("Mesmo e-mail na equipe e como cliente", () => {
  it("abre as duas áreas e vai de uma à outra", async () => {
    m.roles = ["customer", "staff"];
    app("/app");
    expect(await screen.findByText("meus cartões")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Painel da loja" }));
    expect(await screen.findByText("caixa")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Meus selos" }));
    expect(await screen.findByText("meus cartões")).toBeTruthy();
    expect(m.calls).not.toContain("use_as_customer");
  });

  it("funcionário que não era cliente passa a ser ao abrir Meus selos", async () => {
    app("/restaurant/qr-venda");
    fireEvent.click(await screen.findByRole("button", { name: "Meus selos" }));
    expect(await screen.findByText("meus cartões")).toBeTruthy();
    expect(m.calls).toContain("use_as_customer");
  });

  it("só funcionário não abre o app do cliente pelo endereço", async () => {
    app("/app");
    expect(await screen.findByText("caixa")).toBeTruthy();
  });

  it("cliente não abre o painel nem vê o atalho", async () => {
    m.roles = ["customer"]; m.staff = null;
    app("/restaurant/qr-venda");
    expect(await screen.findByText("meus cartões")).toBeTruthy();
    expect(screen.queryByText("Painel da loja")).toBeNull();
  });

  it("quem saiu da equipe continua no app do cliente", async () => {
    m.roles = ["customer", "staff"]; m.staff = null;
    app("/restaurant/qr-venda");
    expect(await screen.findByText("meus cartões")).toBeTruthy();
    expect(screen.queryByText("Painel da loja")).toBeNull();
  });
});

describe("Mesma pessoa em várias lojas", () => {
  const two = [{ id: "r1", name: "Loja A" }, { id: "r2", name: "Loja B" }];
  it("caixa com duas lojas escolhe em qual está", async () => {
    m.units = two;
    app("/restaurant/qr-venda");
    fireEvent.change(await screen.findByLabelText("Unidade"), { target: { value: "r2" } });
    await waitFor(() => expect(m.calls).toContain("switch_unit"));
  });

  it("tablet do balcão com PIN não troca de loja nem abre selos", async () => {
    m.units = two;
    setPinStore("r1");
    app("/restaurant/qr-venda");
    await screen.findByText("caixa");
    await waitFor(() => expect(m.calls).toContain("my_units"));
    expect(screen.queryByLabelText("Unidade")).toBeNull();
    expect(screen.queryByRole("button", { name: "Meus selos" })).toBeNull();
  });
});
