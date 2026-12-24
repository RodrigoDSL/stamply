import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ rpc: vi.fn(), toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1", timezone: "America/Sao_Paulo" } }) }));
vi.mock("sonner", () => ({ toast: m.toast }));

import { StoreChallenges } from "@/components/StoreChallenges";
import { ChallengesSection } from "@/components/ChallengesSection";

const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();

beforeEach(() => { m.rpc.mockReset(); m.toast.error.mockReset(); });

describe("Desafios", () => {
  it("cliente vê o progresso", async () => {
    m.rpc.mockResolvedValue([{ id: "c1", title: "Maratona", visits_needed: 4, ends_at: soon, bonus_stamps: 5, progress: 1, completed: false }]);
    render(<StoreChallenges restaurantId="r1" />);
    await waitFor(() => expect(screen.getByText("Maratona")).toBeTruthy());
    expect(screen.getByText("1 de 4 visitas")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("1");
    expect(m.rpc).toHaveBeenCalledWith("store_challenges", { p_restaurant_id: "r1" });
  });

  it("loja sem desafios não mostra nada", async () => {
    m.rpc.mockResolvedValue([]);
    const { container } = render(<StoreChallenges restaurantId="r1" />);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("dono vê a mensagem do banco quando passa do limite", async () => {
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "restaurant_challenges" ? [] : { ok: false, error: "too_many" }));
    render(<ChallengesSection />);
    fireEvent.change(screen.getByLabelText("Nome do desafio"), { target: { value: "Maratona" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar desafio" }));
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith("Já existem 3 desafios ativos. Encerre um para criar outro."));
  });
});
