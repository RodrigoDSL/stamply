import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn(), signUp: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: { auth: { signUp: m.signUp } } }));
vi.mock("@/lib/config", () => ({ APP_URL: "https://stamply.app", CATEGORIES: ["Café"] }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: null, role: null, loading: false }), fetchRole: vi.fn() }));

import { ReferFriend } from "@/components/ReferFriend";
import AuthPage from "@/pages/auth/AuthPage";

beforeEach(() => { m.rpc.mockReset(); m.signUp.mockReset(); });

describe("Indique um amigo", () => {
  it("compartilha o link com o código do cliente e a loja", async () => {
    m.rpc.mockResolvedValue("AB23CD45");
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share });
    render(<ReferFriend slug="pao-amigo" storeName="Pão Amigo" referrerStamps={2} friendStamps={1} />);
    expect(screen.getByText(/você ganha 2 selos e a pessoa ganha 1 selo/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Indicar um amigo" }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(share.mock.calls[0][0].url).toBe("https://stamply.app/cadastro?ref=AB23CD45&loja=pao-amigo");
    expect(m.rpc).toHaveBeenCalledWith("my_referral_code");
  });

  it("cadastro pelo link envia a indicação nos dados da conta", async () => {
    m.signUp.mockResolvedValue({ data: { session: null }, error: null });
    render(
      <MemoryRouter initialEntries={["/cadastro?ref=ab23cd45&loja=pao-amigo"]}>
        <AuthPage kind="customer" initialMode="signup" />
      </MemoryRouter>
    );
    expect(screen.getByRole("status").textContent).toContain("indicado por um amigo");
    fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value: "Caio" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "caio@x.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    await waitFor(() => expect(m.signUp).toHaveBeenCalled());
    expect(m.signUp.mock.calls[0][0].options.data).toMatchObject({ ref_code: "AB23CD45", ref_store: "pao-amigo", account_type: "customer" });
  });
});
