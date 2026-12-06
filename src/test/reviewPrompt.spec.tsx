import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));

import { ReviewPrompt } from "@/components/ReviewPrompt";

const GOOGLE = "https://g.page/r/loja/review";

describe("Avaliação pós-visita", () => {
  beforeEach(() => m.rpc.mockReset());

  it("nota 5 com comentário envia e convida ao Google", async () => {
    m.rpc.mockResolvedValue({ ok: true, google_review_url: GOOGLE });
    render(<ReviewPrompt movementId="mv-1" restaurantName="Café Bom" />);
    fireEvent.click(screen.getByRole("radio", { name: "5 estrelas" }));
    fireEvent.change(screen.getByLabelText("Comentário"), { target: { value: " Ótimo! " } });
    fireEvent.click(screen.getByLabelText("Enviar sem meu nome"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Obrigado pela avaliação!")).toBeTruthy());
    expect(m.rpc).toHaveBeenCalledWith("submit_review", { p_movement_id: "mv-1", p_rating: 5, p_comment: "Ótimo!", p_anonymous: true });
    expect(screen.getByRole("link", { name: /Avaliar também no Google/ }).getAttribute("href")).toBe(GOOGLE);
  });

  it("nota 3 não convida ao Google", async () => {
    m.rpc.mockResolvedValue({ ok: true, google_review_url: GOOGLE });
    render(<ReviewPrompt movementId="mv-1" restaurantName="Café Bom" />);
    fireEvent.click(screen.getByRole("radio", { name: "3 estrelas" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Obrigado pela avaliação!")).toBeTruthy());
    expect(screen.queryByRole("link", { name: /Google/ })).toBeNull();
  });

  it("depois do selo, acha a visita da loja e some ao pular", async () => {
    m.rpc.mockResolvedValue([{ movement_id: "mv-9", restaurant_id: "r-1", restaurant_name: "Café Bom", created_at: "" }]);
    render(<ReviewPrompt restaurantId="r-1" restaurantName="Café Bom" />);
    await waitFor(() => expect(screen.getByText("Como foi sua visita em Café Bom?")).toBeTruthy());
    expect(m.rpc).toHaveBeenCalledWith("my_reviewable_visits");
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByText(/Como foi sua visita/)).toBeNull();
  });

  it("sem visita para avaliar não mostra nada", async () => {
    m.rpc.mockResolvedValue([]);
    const { container } = render(<ReviewPrompt restaurantId="r-1" restaurantName="Café Bom" />);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
