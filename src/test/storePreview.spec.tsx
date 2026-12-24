import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn(async (_n: string) => [] as unknown), toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }), sync: vi.fn() }));
vi.mock("sonner", () => ({ toast: m.toast }));
vi.mock("@/lib/wallet", async (orig) => ({ ...(await orig<object>()), syncWalletIfChanged: m.sync }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "dono" }, restaurant: { id: "r1", slug: "bk", name: "Loja" } }) }));
vi.mock("@/components/StoreCampaignCards", () => ({ StoreCampaignCards: () => null }));
vi.mock("@/lib/customerData", async (orig) => ({
  ...(await orig<object>()), loadStoreMenu: async () => [],
  loadStore: async () => ({
    restaurant: { id: "r1", slug: "bk", name: "Loja", brand_id: "b1", brand_color: "#FF7A00", category: "Lanches", city: null, description: null, referral_enabled: true },
    program: { id: "p1", name: "Cartão", description: null, stamps_required: 10 },
    rewards: [{ id: "a", name: "Café", stamps_cost: 5, stock: null, is_active: true, program_id: "p1", restaurant_id: "r1", description: null, sort_order: 0 }],
    balance: null
  })
}));

import StorePreview from "@/pages/restaurant/StorePreview";

describe("Ver a loja como cliente", () => {
  beforeEach(() => { m.rpc.mockClear(); m.toast.mockClear(); });

  it("mostra a loja com clientes de exemplo e nenhum botão grava nada", async () => {
    const u = userEvent.setup();
    render(<MemoryRouter><StorePreview /></MemoryRouter>);
    expect(await screen.findByText("Faltam 5 selos")).toBeTruthy();
    expect(screen.queryByLabelText("Salvar nos favoritos")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Mostrar meu cartão" }));
    await u.click(screen.getByRole("button", { name: "Indicar um amigo" }));
    await u.click(screen.getByText("Com prêmio"));
    await u.click(await screen.findByRole("button", { name: "Resgatar" }));
    await u.click(await screen.findByRole("button", { name: "Gerar QR de resgate" }));
    expect(m.toast).toHaveBeenCalledTimes(3);
    const calls = m.rpc.mock.calls.map((c) => c[0]);
    for (const w of ["create_redemption", "my_store_card", "my_referral_code"]) expect(calls).not.toContain(w);
    expect(m.sync).not.toHaveBeenCalled();
  });
});
