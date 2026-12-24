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
    fireEvent.change(screen.getByLabelText("Nome do restaurante"), { target: { value: "Padaria Bela Vista" } });
    expect(screen.getByText("Padaria Bela Vista")).toBeTruthy();
  });

  it("cada login leva ao outro, e esqueci a senha volta para o login certo", () => {
    const { unmount } = show(<AuthPage kind="customer" />);
    expect(screen.getByRole("link", { name: "Acesse o Portal do Parceiro" }).getAttribute("href")).toBe("/restaurant/login");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" }).getAttribute("href")).toBe("/esqueci-senha?tipo=customer");
    unmount();
    show(<ForgotPassword />, "/esqueci-senha?tipo=restaurant");
    expect(screen.getByRole("link", { name: "Voltar ao login" }).getAttribute("href")).toBe("/restaurant/login");
  });
});
