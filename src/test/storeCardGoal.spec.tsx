import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Caso real (Burguer King): cartela do programa com 10, mas a próxima recompensa (Combo Cafe) custa 5.
// O card mostrava "0 / 10" e 10 círculos ao lado de "Faltam 5 selos para Combo Cafe".
const m = vi.hoisted(() => ({ store: vi.fn() }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStore: m.store, loadStoreMenu: async () => [] }));
vi.mock("@/lib/supabase", () => ({ rpc: async () => [], supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import StorePage from "@/pages/customer/StorePage";

const rw = (id: string, name: string, cost: number) => ({ id, name, stamps_cost: cost, stock: null, is_active: true, program_id: "p1", restaurant_id: "r1", description: null, sort_order: 0 });
const data = (balance: number) => ({
  restaurant: { id: "r1", slug: "bk", name: "Burguer King", brand_color: "#d62300", category: "Lanches", city: null, description: null },
  program: { id: "p1", name: "Promoção Ano Novo BK", description: null, stamps_required: 10 },
  rewards: [rw("a", "Combo Natal", 10), rw("b", "Combo Cafe", 5)],
  balance: { balance, last_visit_at: null }
});

function renderAt(balance: number) {
  m.store.mockResolvedValue(data(balance));
  return render(<MemoryRouter initialEntries={["/app/loja/bk"]}><Routes><Route path="/app/loja/:slug" element={<StorePage />} /></Routes></MemoryRouter>);
}

const card = () => screen.getByText("Seus selos").closest(".ticket") as HTMLElement;
const circles = () => card().querySelectorAll(".aspect-square").length;

describe("Card de selos da loja: meta, grade e 'Faltam' usam a mesma fonte", () => {
  it("meta de 5 (Combo Cafe): mostra 0 / 5, 5 círculos e faltam 5", async () => {
    renderAt(0);
    await waitFor(() => expect(screen.getByText("Seus selos")).toBeTruthy());
    expect(card().textContent).toContain("0 / 5");
    expect(circles()).toBe(5);
    expect(card().textContent).toMatch(/Faltam\s*5 selos\s*para Combo Cafe/);
  });

  it("depois de liberar o Combo Cafe, a meta passa a ser o Combo Natal (10)", async () => {
    renderAt(6);
    await waitFor(() => expect(screen.getByText("Seus selos")).toBeTruthy());
    expect(card().textContent).toContain("6 / 10");
    expect(circles()).toBe(10);
    expect(card().textContent).toMatch(/Faltam\s*4 selos\s*para Combo Natal/);
  });

  it("tudo liberado: grade cheia na maior recompensa", async () => {
    renderAt(12);
    await waitFor(() => expect(screen.getByText("Seus selos")).toBeTruthy());
    expect(card().textContent).toContain("12 / 10");
    expect(circles()).toBe(10);
    expect(card().textContent).toContain("Tudo liberado!");
  });
});
