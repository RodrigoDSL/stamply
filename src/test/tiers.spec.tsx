import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ rpc: vi.fn(), rpcAll: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, rpcAll: m.rpcAll, supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1", slug: "cafe", tiers_enabled: true } }) }));

import { TierProgress } from "@/components/TierBadge";
import Customers from "@/pages/restaurant/Customers";
import { MemoryRouter } from "react-router-dom";

const row = (id: string, name: string, tier: string) => ({
  customer_id: id, full_name: name, phone: null, email: null, marketing_opt_in: false, balance: 1, lifetime_earned: 1,
  lifetime_spent: 0, visits: 1, first_visit_at: null, last_visit_at: null, redemptions: 0, tier, visits_12m: 1
});

describe("Níveis", () => {
  it("cliente vê o nível e quanto falta", () => {
    render(<TierProgress t={{ restaurant_id: "r1", enabled: true, tier: "silver", visits: 7, next_tier: "gold", missing: 8 }} />);
    expect(screen.getByText("Prata")).toBeTruthy();
    expect(screen.getByText("Faltam 8 visitas para Ouro")).toBeTruthy();
  });

  it("dono filtra clientes por nível", async () => {
    m.rpcAll.mockResolvedValue([row("a", "Ana", "gold"), row("b", "Beto", "bronze")]);
    render(<MemoryRouter><Customers /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Ana")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Filtrar por nível"), { target: { value: "gold" } });
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.queryByText("Beto")).toBeNull();
  });
});
