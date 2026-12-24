import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ signIn: vi.fn(), signOut: vi.fn(), fetchRole: vi.fn(), navigate: vi.fn(), auth: { value: {} as object } }));
vi.mock("@/lib/supabase", () => ({ rpc: vi.fn(), supabase: { auth: { signInWithPassword: m.signIn, signOut: m.signOut } } }));
vi.mock("@/lib/config", () => ({ APP_URL: "https://stamply.app", CATEGORIES: ["Café"] }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => m.auth.value, fetchRole: m.fetchRole }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<object>()), useNavigate: () => m.navigate }));

import AuthPage from "@/pages/auth/AuthPage";

const login = async (kind: "customer" | "restaurant", path = "/") => {
  render(<MemoryRouter initialEntries={[path]}><AuthPage kind={kind} /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "a@x.com" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "12345678" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
};

beforeEach(() => {
  m.auth.value = { user: null, role: null, loading: false, signOut: m.signOut };
  m.signIn.mockReset().mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  m.navigate.mockReset(); m.signOut.mockReset(); m.fetchRole.mockReset();
});

describe("Cada porta só aceita a própria conta", () => {
  it.each(["restaurant", "manager", "staff"])("conta de loja (%s) não entra pelo login do cliente", async (role) => {
    m.fetchRole.mockResolvedValue(role);
    await login("customer", "/?next=/app/selos");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Esta conta é de loja/);
    expect(m.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(m.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ir para o login da loja" }));
    expect(m.navigate).toHaveBeenCalledWith("/restaurant/login", { state: { email: "a@x.com" } });
  });

  it("conta de cliente não entra pelo login da loja", async () => {
    m.fetchRole.mockResolvedValue("customer");
    await login("restaurant");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Esta conta é de cliente/);
    expect(m.signOut).toHaveBeenCalledWith({ scope: "local" });
    fireEvent.click(screen.getByRole("button", { name: "Ir para o login do cliente" }));
    expect(m.navigate).toHaveBeenCalledWith("/login", { state: { email: "a@x.com" } });
  });

  it.each(["restaurant", "manager", "staff"])("equipe da loja (%s) entra pela porta da loja", async (role) => {
    m.fetchRole.mockResolvedValue(role);
    await login("restaurant");
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith(role === "staff" ? "/restaurant/qr-venda" : "/restaurant", { replace: true }));
    expect(m.signOut).not.toHaveBeenCalled();
  });

  it("com a loja já aberta, o login do cliente avisa e oferece sair", () => {
    m.auth.value = { user: { id: "u1" }, role: "restaurant", loading: false, signOut: m.signOut };
    render(<MemoryRouter><AuthPage kind="customer" /></MemoryRouter>);
    expect(screen.getByRole("alert").textContent).toMatch(/Há uma conta de loja aberta/);
    fireEvent.click(screen.getByRole("button", { name: "Sair e entrar como cliente" }));
    expect(m.signOut).toHaveBeenCalled();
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
