import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), refresh: vi.fn(), toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: { functions: { invoke: m.invoke } } }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ role: "restaurant", restaurant: { id: "u1" }, refresh: m.refresh }) }));
vi.mock("sonner", () => ({ toast: m.toast }));

import { UnitSwitcher } from "@/components/UnitSwitcher";
import { UnitsSection } from "@/components/UnitsSection";

const UNITS = [
  { id: "u1", name: "Sabor", slug: "s", city: null, is_active: true, is_primary: true, is_current: true },
  { id: "u2", name: "Sabor Centro", slug: "c", city: "Recife", is_active: true, is_primary: false, is_current: false }
];

beforeEach(() => { m.rpc.mockReset(); m.invoke.mockReset(); m.refresh.mockReset(); m.toast.error.mockReset(); });

describe("Unidades", () => {
  it("troca de unidade pelo seletor", async () => {
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "my_units" ? UNITS : { ok: true }));
    render(<UnitSwitcher />);
    const sel = await screen.findByLabelText("Unidade");
    fireEvent.change(sel, { target: { value: "u2" } });
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("switch_unit", { p_id: "u2" }));
    await waitFor(() => expect(m.refresh).toHaveBeenCalled());
  });

  it("com uma unidade só, não mostra o seletor", async () => {
    m.rpc.mockResolvedValue([UNITS[0]]);
    const { container } = render(<UnitSwitcher />);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("criar unidade sem Pro mostra o aviso; com sucesso atualiza a cobrança", async () => {
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "my_units" ? UNITS : { ok: false, error: "needs_pro" }));
    render(<UnitsSection />);
    await screen.findByText("1 unidade extra: + R$ 49,00/mês no plano Pro");
    fireEvent.change(screen.getByLabelText("Nome da unidade"), { target: { value: "Sabor Norte" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar unidade" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith("Unidades extras fazem parte do plano Pro. Veja em Plano."));
    expect(m.invoke).not.toHaveBeenCalled();

    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "my_units" ? UNITS : { ok: true, id: "u3" }));
    m.invoke.mockResolvedValue({ data: { ok: true } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar unidade" }));
    await waitFor(() => expect(m.invoke).toHaveBeenCalledWith("billing-checkout", { body: { action: "sync" } }));
  });
});
