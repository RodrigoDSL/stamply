import { describe, expect, it, vi } from "vitest";
import { useEffect } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({ store: vi.fn(), promos: 1 as number | null, chal: 2 as number | null }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStore: m.store, loadStoreMenu: async () => [] }));
vi.mock("@/lib/supabase", () => ({ rpc: async () => [], supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/StoreCampaignCards", () => ({
  StoreCampaignCards: ({ onMissing }: { onMissing: (n: number | null) => void }) => { useEffect(() => onMissing(m.promos), []); return <h2>Promoções com prêmio</h2>; }
}));
vi.mock("@/components/StoreChallenges", () => ({
  StoreChallenges: ({ onMissing }: { onMissing: (n: number | null) => void }) => { useEffect(() => onMissing(m.chal), []); return <h2>Desafios</h2>; }
}));

import StorePage from "@/pages/customer/StorePage";

const data = (balance: number) => ({
  restaurant: { id: "r1", slug: "bk", name: "Burguer King", brand_id: "b1", brand_color: "#d62300", category: "Lanches", city: null, description: null },
  program: { id: "p1", name: "Cartão Fidelidade BK", description: "1 selo por compra", stamps_required: 10 },
  rewards: [{ id: "a", name: "Combo Cafe", stamps_cost: 5, stock: null, is_active: true, program_id: "p1", restaurant_id: "r1", description: null, sort_order: 0 }],
  balance: { balance, last_visit_at: null }
});
const orderOf = (text: string) => Number((screen.getByText(text).closest("[style]") as HTMLElement).style.order);

describe("Blocos da loja", () => {
  it("títulos claros e o mais perto do prêmio primeiro", async () => {
    m.store.mockResolvedValue(data(1)); // cartão: faltam 4; promoção: falta 1; desafio: faltam 2
    render(<MemoryRouter initialEntries={["/app/loja/bk"]}><Routes><Route path="/app/loja/:slug" element={<StorePage />} /></Routes></MemoryRouter>);
    expect(await screen.findByText("Seu cartão")).toBeTruthy();
    expect(screen.getByText(/Junte selos a cada compra e troque por recompensas · Cartão Fidelidade BK/)).toBeTruthy();
    expect(screen.getByText("Troque seus selos")).toBeTruthy();
    await waitFor(() => expect(orderOf("Promoções com prêmio")).toBe(0));
    expect(orderOf("Desafios")).toBe(1);
    expect(orderOf("Seu cartão")).toBe(2);
  });

  it("prêmio do cartão liberado: cartão vem primeiro", async () => {
    m.store.mockResolvedValue(data(6));
    render(<MemoryRouter initialEntries={["/app/loja/bk"]}><Routes><Route path="/app/loja/:slug" element={<StorePage />} /></Routes></MemoryRouter>);
    expect(await screen.findByText("Seu cartão")).toBeTruthy();
    await waitFor(() => expect(orderOf("Seu cartão")).toBe(0));
  });
});
