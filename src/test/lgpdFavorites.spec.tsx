import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn(), signOut: vi.fn(), navigate: vi.fn(), inserted: [] as unknown[], deleted: 0, favRows: [] as unknown[] }));
vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u1", email: "ana@x.com" }, profile: { full_name: "Ana Souza", created_at: "2026-01-01" }, refresh: vi.fn(), signOut: m.signOut })
}));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<object>()), useNavigate: () => m.navigate }));
vi.mock("@/lib/supabase", () => {
  const q = () => {
    const b: Record<string, unknown> = {};
    for (const k of ["select", "eq", "update"]) b[k] = () => b;
    b.delete = () => { m.deleted++; return b; };
    b.insert = (row: unknown) => { m.inserted.push(row); return b; };
    b.then = (r: (v: unknown) => unknown) => r({ data: m.favRows, error: null });
    return b;
  };
  return { rpc: m.rpc, supabase: { from: q, auth: { updateUser: vi.fn() } } };
});

vi.mock("@/components/Appearance", () => ({ Appearance: () => null }));
vi.mock("@/components/InstallApp", () => ({ InstallApp: () => null }));

import ProfilePage from "@/pages/customer/ProfilePage";
import Legal from "@/pages/Legal";
import { useFavorites } from "@/lib/favorites";

describe("Privacidade e meus dados", () => {
  it("só exclui a conta depois de digitar EXCLUIR, e então sai", async () => {
    m.rpc.mockResolvedValue({ ok: true });
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /Excluir minha conta/ }));
    const go = screen.getByRole("button", { name: "Excluir conta para sempre" });
    expect((go as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Para confirmar, digite EXCLUIR"), { target: { value: "excluir" } });
    fireEvent.click(go);
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("delete_my_account"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/clientes", { replace: true }));
    expect(m.signOut).toHaveBeenCalled();
  });

  it("mostra os termos e a política de privacidade", () => {
    const { unmount } = render(<MemoryRouter><Legal kind="termos" /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Termos de uso" })).toBeTruthy();
    unmount();
    render(<MemoryRouter><Legal kind="privacidade" /></MemoryRouter>);
    expect(screen.getByText(/Seus direitos \(LGPD\)/)).toBeTruthy();
  });
});

describe("Lojas favoritas", () => {
  it("carrega, adiciona e remove favoritos", async () => {
    m.favRows = [{ restaurant_id: "r1" }];
    const { result } = renderHook(() => useFavorites("u1"));
    await waitFor(() => expect(result.current.isFav("r1")).toBe(true));
    await act(() => result.current.toggle("r2"));
    expect(result.current.isFav("r2")).toBe(true);
    expect(m.inserted).toEqual([{ customer_id: "u1", restaurant_id: "r2" }]);
    await act(() => result.current.toggle("r1"));
    expect(result.current.isFav("r1")).toBe(false);
    expect(m.deleted).toBe(1);
  });
});
