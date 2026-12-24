import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ signIn: vi.fn(), signOut: vi.fn(), fetchRole: vi.fn(), navigate: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: vi.fn(), supabase: { auth: { signInWithPassword: m.signIn, signOut: m.signOut } } }));
vi.mock("@/lib/config", () => ({ APP_URL: "https://stamply.app", CATEGORIES: ["Café"] }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: null, role: null, loading: false }), fetchRole: m.fetchRole }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<object>()), useNavigate: () => m.navigate }));

import AuthPage from "@/pages/auth/AuthPage";

const login = async (kind: "customer" | "restaurant", path = "/") => {
  render(<MemoryRouter initialEntries={[path]}><AuthPage kind={kind} /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "a@x.com" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "12345678" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
};

beforeEach(() => {
  m.signIn.mockReset().mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  m.navigate.mockReset(); m.signOut.mockReset(); m.fetchRole.mockReset();
});

describe("Login sem revelar o tipo da conta", () => {
  it("conta de restaurante no login do cliente vai para o painel, sem mensagem", async () => {
    m.fetchRole.mockResolvedValue("restaurant");
    await login("customer", "/?next=/app/selos");
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/restaurant", { replace: true }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.textContent).not.toMatch(/conta de restaurante/i);
  });

  it("conta de cliente no login do parceiro vai para o app do cliente", async () => {
    m.fetchRole.mockResolvedValue("customer");
    await login("restaurant");
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/app", { replace: true }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("o next só vale para a área certa", async () => {
    m.fetchRole.mockResolvedValue("customer");
    await login("customer", "/?next=/app/selos");
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/app/selos", { replace: true }));
  });

  it("conta sem papel sai e vê a mensagem genérica", async () => {
    m.fetchRole.mockResolvedValue(null);
    await login("customer");
    expect((await screen.findByRole("alert")).textContent).toBe("E-mail ou senha incorretos.");
    expect(m.signOut).toHaveBeenCalled();
  });
});
