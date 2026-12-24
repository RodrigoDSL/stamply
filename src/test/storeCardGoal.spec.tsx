import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// A cartela é sempre a configurada no painel (aqui, 8). O próximo prêmio só aparece no "Faltam X".
const m = vi.hoisted(() => ({ store: vi.fn() }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStore: m.store, loadStoreMenu: async () => [] }));
vi.mock("@/lib/supabase", () => ({ rpc: async () => [], supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import StorePage from "@/pages/customer/StorePage";

const rw = (id: string, name: string, cost: number) => ({ id, name, stamps_cost: cost, stock: null, is_active: true, program_id: "p1", restaurant_id: "r1", description: null, sort_order: 0 });
const data = (balance: number) => ({
  restaurant: { id: "r1", slug: "bk", name: "Burguer King", brand_color: "#d62300", category: "Lanches", city: null, description: null },
  program: { id: "p1", name: "Promoção Ano Novo BK", description: null, stamps_required: 8 },
  rewards: [rw("a", "Combo Natal", 10), rw("b", "Combo Cafe", 5)],
  balance: { balance, last_visit_at: null }
});

function renderAt(balance: number) {
  m.store.mockResolvedValue(data(balance));
  return render(<MemoryRouter initialEntries={["/app/loja/bk"]}><Routes><Route path="/app/loja/:slug" element={<StorePage />} /></Routes></MemoryRouter>);
}

const card = () => screen.getByText("Seus selos").closest(".ticket") as HTMLElement;
const circles = () => card().querySelectorAll(".aspect-square").length;

describe("Cartão da loja: grade e 'N / total' usam o tamanho da cartela", () => {
  it.each([
    [0, "0 / 8", /Faltam\s*5 selos\s*para Combo Cafe/],
    [6, "6 / 8", /Faltam\s*4 selos\s*para Combo Natal/],
    [9, "9 selos", /Falta\s*1 selo\s*para Combo Natal/], // mais selos que espaços
    [12, "12 selos", /Tudo liberado!/]
  ])("saldo %i mostra %s com 8 espaços", async (bal, label, text) => {
    renderAt(bal);
    await waitFor(() => expect(screen.getByText("Seus selos")).toBeTruthy());
    expect(card().textContent).toContain(label);
    expect(circles()).toBe(8);
    expect(card().textContent).toMatch(text);
  });
});
