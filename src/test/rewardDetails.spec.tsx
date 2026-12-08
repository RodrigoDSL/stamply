import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({ store: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStore: m.store, loadStoreMenu: async () => [] }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import StorePage from "@/pages/customer/StorePage";

const rw = (id: string, name: string, cost: number, extra: object = {}) => ({
  id, name, stamps_cost: cost, stock: null, daily_limit: null, customer_daily_limit: null, image_url: null,
  is_active: true, program_id: "p1", restaurant_id: "r1", description: null, sort_order: 0, ...extra
});
const data = {
  restaurant: { id: "r1", slug: "bk", name: "Burguer King", brand_color: "#d62300", category: "Lanches", city: null, description: null },
  program: { id: "p1", name: "Promoção Ano Novo BK", description: "1 whopper grátis para cada compra acima de R$50,00", stamps_required: 10 },
  rewards: [
    rw("a", "Combo Natal", 10, { stock: 99, daily_limit: 20, customer_daily_limit: 1, description: "Compre whopper e uma coca" }),
    rw("b", "Combo Cafe", 5)
  ],
  balance: { balance: 6, last_visit_at: null }
};

function renderAt(url = "/app/loja/bk") {
  m.store.mockResolvedValue(data);
  m.rpc.mockImplementation(async (fn: string) => fn === "reward_limits_today" ? [{ reward_id: "a", left_today: 7, my_left_today: 1 }] : []);
  return render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/app/loja/:slug" element={<StorePage />} /></Routes></MemoryRouter>);
}
const dialog = () => screen.getByRole("dialog", { name: "Detalhes da recompensa" });

describe("Detalhes da recompensa", () => {
  it("abre ao tocar e mostra tudo que existe", async () => {
    renderAt();
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalhes de Combo Natal" }));
    const d = dialog();
    expect(within(d).getByText("Combo Natal")).toBeTruthy();
    expect(within(d).getByText("Compre whopper e uma coca")).toBeTruthy();
    expect(within(d).getByText("Você tem 6 selos")).toBeTruthy();
    expect(within(d).getAllByText("Faltam 4 selos").length).toBeGreaterThan(0);
    expect(within(d).getByText("Restam 99 unidades")).toBeTruthy();
    await waitFor(() => expect(within(dialog()).getByText("Até 20 por dia na loja · restam 7 hoje")).toBeTruthy());
    expect(within(d).getByText("1 por cliente por dia")).toBeTruthy();
    expect(within(d).getByText("1 whopper grátis para cada compra acima de R$50,00")).toBeTruthy();
    expect(within(d).queryByRole("button", { name: "Resgatar" })).toBeNull();

    fireEvent.click(within(d).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Detalhes da recompensa" })).toBeNull());
  });

  it("abre direto pelo link e leva à confirmação quando dá para resgatar", async () => {
    renderAt("/app/loja/bk?recompensa=b");
    const d = await screen.findByRole("dialog", { name: "Detalhes da recompensa" });
    expect(within(d).getByText("Já dá para resgatar")).toBeTruthy();
    fireEvent.click(within(d).getByRole("button", { name: "Resgatar" }));
    expect(await screen.findByRole("dialog", { name: "Resgatar recompensa" })).toBeTruthy();
  });

  it("o botão Resgatar da lista continua indo direto para a confirmação", async () => {
    renderAt();
    const btns = await screen.findAllByRole("button", { name: "Resgatar" });
    fireEvent.click(btns[0]);
    expect(await screen.findByRole("dialog", { name: "Resgatar recompensa" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Detalhes da recompensa" })).toBeNull();
  });
});
