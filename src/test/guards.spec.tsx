import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = vi.hoisted(() => ({ value: { user: null as null | { id: string }, role: null as string | null, loading: false } }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => auth.value }));

import { RequireRole } from "@/auth/guards";

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>login cliente</p>} />
        <Route path="/restaurant/login" element={<p>login restaurante</p>} />
        <Route element={<RequireRole role="customer" />}>
          <Route path="/app" element={<p>app cliente</p>} />
          <Route path="/app/selos" element={<p>meus selos</p>} />
        </Route>
        <Route element={<RequireRole role="restaurant" />}>
          <Route path="/restaurant" element={<p>painel</p>} />
          <Route path="/restaurant/clientes" element={<p>clientes</p>} />
          <Route path="/restaurant/qr-venda" element={<p>qr venda</p>} />
          <Route path="/restaurant/boas-vindas" element={<p>boas-vindas</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

const as = (role: string | null, user = true) => {
  auth.value = { user: user ? { id: "u1" } : null, role, loading: false };
};

describe("RequireRole", () => {
  beforeEach(() => as(null, false));

  it("sem login vai para o login certo de cada área", () => {
    at("/app/selos");
    expect(screen.getByText("login cliente")).toBeTruthy();
  });

  it("sem login no painel vai para o login do restaurante", () => {
    at("/restaurant/clientes");
    expect(screen.getByText("login restaurante")).toBeTruthy();
  });

  it("restaurante não entra no app do cliente", () => {
    as("restaurant");
    at("/app/selos");
    expect(screen.queryByText("meus selos")).toBeNull();
    expect(screen.getByText("painel")).toBeTruthy();
  });

  it("cliente não entra no painel", () => {
    as("customer");
    at("/restaurant/clientes");
    expect(screen.queryByText("clientes")).toBeNull();
  });

  it("funcionário abre o QR de venda, mas não a lista de clientes", () => {
    as("staff");
    at("/restaurant/qr-venda");
    expect(screen.getByText("qr venda")).toBeTruthy();
  });

  it("funcionário é desviado de telas do dono", () => {
    as("staff");
    at("/restaurant/clientes");
    expect(screen.queryByText("clientes")).toBeNull();
  });

  it("dono abre o painel inteiro", () => {
    as("restaurant");
    at("/restaurant/clientes");
    expect(screen.getByText("clientes")).toBeTruthy();
  });

  it("gerente abre o painel inteiro", () => {
    as("manager");
    at("/restaurant/clientes");
    expect(screen.getByText("clientes")).toBeTruthy();
  });

  it("gerente não abre as boas-vindas do dono nem o app do cliente", () => {
    as("manager");
    at("/restaurant/boas-vindas");
    expect(screen.queryByText("boas-vindas")).toBeNull();
    expect(screen.getByText("painel")).toBeTruthy();
  });

  it("gerente no app do cliente vai para o painel", () => {
    as("manager");
    at("/app/selos");
    expect(screen.getByText("painel")).toBeTruthy();
  });
});
