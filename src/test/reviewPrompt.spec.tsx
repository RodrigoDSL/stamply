import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));

import { ReviewPrompt } from "@/components/ReviewPrompt";
import { ReviewsCard } from "@/components/ReviewsCard";

const GOOGLE = "https://g.page/r/loja/review";

describe("Avaliação do resgate (cliente)", () => {
  beforeEach(() => m.rpc.mockReset());

  it("nota 5 com comentário envia e convida ao Google", async () => {
    m.rpc.mockResolvedValue({ ok: true, google_review_url: GOOGLE });
    render(<ReviewPrompt redemptionId="rd-1" rewardName="Café grátis" />);
    expect(screen.getByText("Como estava o seu Café grátis?")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "5 estrelas" }));
    fireEvent.change(screen.getByLabelText("Comentário"), { target: { value: " Ótimo! " } });
    fireEvent.click(screen.getByLabelText("Enviar sem meu nome"));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Obrigado pela avaliação!")).toBeTruthy());
    expect(m.rpc).toHaveBeenCalledWith("submit_review", { p_redemption_id: "rd-1", p_rating: 5, p_comment: "Ótimo!", p_anonymous: true });
    expect(screen.getByRole("link", { name: /Avaliar também no Google/ }).getAttribute("href")).toBe(GOOGLE);
  });

  it("nota 3 não convida ao Google", async () => {
    m.rpc.mockResolvedValue({ ok: true, google_review_url: GOOGLE });
    render(<ReviewPrompt redemptionId="rd-1" rewardName="Café grátis" />);
    fireEvent.click(screen.getByRole("radio", { name: "3 estrelas" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByText("Obrigado pela avaliação!")).toBeTruthy());
    expect(screen.queryByRole("link", { name: /Google/ })).toBeNull();
  });

  it("com verify, só aparece se o resgate ainda pode ser avaliado; some ao pular", async () => {
    m.rpc.mockResolvedValue([{ redemption_id: "rd-9", restaurant_id: "r", restaurant_name: "L", reward_name: "Bolo", confirmed_at: "" }]);
    render(<ReviewPrompt redemptionId="rd-9" rewardName="Bolo" verify />);
    await waitFor(() => expect(screen.getByText("Como estava o seu Bolo?")).toBeTruthy());
    expect(m.rpc).toHaveBeenCalledWith("my_reviewable_redemptions");
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(screen.queryByText(/Como estava/)).toBeNull();
  });

  it("com verify, resgate já avaliado não mostra nada", async () => {
    m.rpc.mockResolvedValue([]);
    const { container } = render(<ReviewPrompt redemptionId="rd-1" rewardName="Bolo" verify />);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

describe("Avaliações no painel (loja)", () => {
  beforeEach(() => m.rpc.mockReset());

  it("mostra média por recompensa e responde um comentário", async () => {
    const now = new Date().toISOString();
    const rows = [
      { id: "v1", rating: 2, comment: "Veio frio", created_at: now, customer_name: null, reward_id: "w", reward_name: "Café grátis", reply: null, reply_at: null },
      { id: "v2", rating: 5, comment: null, created_at: now, customer_name: "Ana", reward_id: "w", reward_name: "Café grátis", reply: null, reply_at: null }
    ];
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "restaurant_reviews" ? rows : { ok: true }));
    render(<ReviewsCard restaurantId="r-1" />);
    await waitFor(() => expect(screen.getByText("Veio frio")).toBeTruthy());
    expect(screen.getByLabelText("Nota por recompensa").textContent).toContain("Café grátis");
    expect(screen.getByText(/Anônimo · Café grátis/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Responder" }));
    fireEvent.change(screen.getByLabelText("Resposta da loja"), { target: { value: "Desculpe! Volte que o próximo é por nossa conta." } });
    fireEvent.click(screen.getByRole("button", { name: "Responder" }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("reply_review", { p_review_id: "v1", p_reply: "Desculpe! Volte que o próximo é por nossa conta." }));
  });
});
