import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const day = 86_400_000;
const ago = (n: number) => new Date(Date.now() - n * day).toISOString();
const store = (id: string, bal: number, costs: number[], last: string) => ({
  restaurant: { id, name: `Loja ${id}`, slug: id, brand_color: "#123456" },
  program: { stamps_required: 10 },
  rewards: costs.map((c) => ({ id: `${id}-${c}`, name: `Prêmio ${id}${c}`, stamps_cost: c, stock: null })),
  balance: { balance: bal, last_visit_at: last }
});

const m = vi.hoisted(() => ({ rpc: vi.fn(), stores: vi.fn(), navigate: vi.fn() }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStores: m.stores }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { full_name: "Ana Souza" } }) }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<object>()), useNavigate: () => m.navigate, useOutletContext: () => ({ unread: 2 }) }));
vi.mock("@/lib/supabase", () => {
  const q = (rows: unknown[]) => {
    const b: Record<string, unknown> = {};
    for (const k of ["select", "eq", "gte", "gt", "order", "limit"]) b[k] = () => b;
    b.then = (r: (v: unknown) => unknown) => r({ data: rows, error: null });
    return b;
  };
  return {
    rpc: m.rpc,
    supabase: {
      from: (t: string) => t === "stamp_movements"
        ? q([{ kind: "earn", delta: 1, created_at: new Date().toISOString() }, { kind: "redeem", delta: -5, created_at: new Date().toISOString() }])
        : q([{ id: "rd1", reward_name: "Café", expires_at: new Date(Date.now() + 600_000).toISOString(), restaurants: { name: "Loja a" } }])
    }
  };
});

import MyStamps from "@/pages/customer/MyStamps";

describe("Painel do cliente (Meus selos)", () => {
  it("organiza o painel por seções", async () => {
    m.stores.mockResolvedValue([store("a", 6, [5, 20], ago(1)), store("b", 9, [10], ago(2)), store("c", 3, [10], ago(45))]);
    m.rpc.mockImplementation(async (fn: string) => fn === "my_tiers"
      ? [{ restaurant_id: "a", enabled: true, tier: "gold", visits: 16, next_tier: "diamond", missing: 4 }]
      : { ok: true, id: "novo" });
    render(<MemoryRouter><MyStamps /></MemoryRouter>);

    await waitFor(() => expect(screen.getByText("Pronto para resgatar")).toBeTruthy());
    expect(screen.getByText(/, Ana$/)).toBeTruthy();
    expect(screen.getByLabelText("Avisos, 2 novos")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("prêmio usado")).toBeTruthy());
    expect(screen.getByText(/Código aberto/)).toBeTruthy();
    expect(screen.getByText(/Última visita há 45 dias/)).toBeTruthy();
    // quase lá: loja b a 1 selo
    const quase = screen.getByRole("region", { name: "Quase lá" });
    expect(within(quase).getByText("Falta 1 selo")).toBeTruthy();
    expect(screen.getByText("Faltam 4 visitas para Diamante · 16 visitas em 12 meses")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: "Com prêmio" }));
    const todos = screen.getByRole("region", { name: /Todos os cartões/ });
    expect(within(todos).queryByText("Loja b")).toBeNull();
    expect(within(todos).getByText("Loja a")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Usar agora" }));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/app/resgate/novo"));
    expect(m.rpc).toHaveBeenCalledWith("create_redemption", { p_reward_id: "a-5" });
  });

  it("sem cartões mostra como começar", async () => {
    m.stores.mockResolvedValue([store("z", 0, [5], ago(1))].map((s) => ({ ...s, balance: null })));
    render(<MemoryRouter><MyStamps /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Nenhum selo ainda")).toBeTruthy());
  });
});
