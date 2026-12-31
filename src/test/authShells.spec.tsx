import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({ rpc: vi.fn(), supabase: { auth: {} } }));
vi.mock("@/lib/config", () => ({ APP_URL: "https://stamply.app", CATEGORIES: ["Restaurantes"] }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: null, role: null, loading: false }), fetchRole: vi.fn() }));

import AuthPage from "@/pages/auth/AuthPage";
import ForgotPassword from "@/pages/auth/ForgotPassword";

const show = (el: JSX.Element, path = "/") => render(<MemoryRouter initialEntries={[path]}>{el}</MemoryRouter>);

describe("Telas de entrada", () => {
  it("no cadastro da loja, o nome digitado aparece na vitrine", () => {
    show(<AuthPage kind="restaurant" />);
    expect(screen.getByRole("heading", { name: "Entre no painel da loja" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));
    fireEvent.change(screen.getByLabelText("Nome da loja"), { target: { value: "Padaria Bela Vista" } });
    expect(screen.getByText("Padaria Bela Vista")).toBeTruthy();
  });

  it("o login da loja explica quem entra e como; o cadastro não", () => {
    show(<AuthPage kind="restaurant" />);
    for (const who of ["Dono", "Gerente e atendente", "Tablet do balcão"]) expect(screen.getAllByText(who).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("tab", { name: "Criar conta" }));
    expect(screen.queryByText("Tablet do balcão")).toBeNull();
  });

  it("o login do cliente não fala da loja, e esqueci a senha volta para o login certo", () => {
    const { container, unmount } = show(<AuthPage kind="customer" />);
    expect(container.querySelectorAll('a[href^="/restaurant"], a[href^="/parceiros"]')).toHaveLength(0);
    expect(screen.getByRole("link", { name: "Esqueci minha senha" }).getAttribute("href")).toBe("/esqueci-senha?tipo=customer");
    unmount();
    show(<ForgotPassword />, "/esqueci-senha?tipo=restaurant");
    expect(screen.getByRole("link", { name: "Voltar ao login" }).getAttribute("href")).toBe("/restaurant/login");
  });
});
