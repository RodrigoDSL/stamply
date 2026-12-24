import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));

import { NpsPrompt } from "@/components/NpsPrompt";
import Security from "@/pages/restaurant/Security";
import AtRisk from "@/pages/restaurant/AtRisk";

const STORE = { restaurant_id: "r1", name: "Café Bom", logo_url: null, visited_at: "2026-12-22T12:00:00Z" };

describe("Pergunta NPS no app do cliente", () => {
  beforeEach(() => m.rpc.mockReset());

  it("nota 4 pergunta o que deu errado e envia com comentário", async () => {
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "my_pending_nps" ? [STORE] : { ok: true }));
    render(<NpsPrompt />);
    expect(await screen.findByText(/quanto você recomendaria Café Bom/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "4" }));
    expect(screen.getByText(/O que deu errado/)).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " Demorou " } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByText(/Obrigado!/);
    expect(m.rpc).toHaveBeenCalledWith("submit_nps", { p_restaurant_id: "r1", p_score: 4, p_comment: "Demorou" });
  });

  it("'Agora não' grava que pulou e some", async () => {
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "my_pending_nps" ? [STORE] : { ok: true }));
    const { container } = render(<NpsPrompt />);
    fireEvent.click(await screen.findByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(container.textContent).toBe(""));
    expect(m.rpc).toHaveBeenCalledWith("submit_nps", { p_restaurant_id: "r1", p_score: null, p_comment: null });
  });

  it("sem visita recente não mostra nada", async () => {
    m.rpc.mockResolvedValue([]);
    const { container } = render(<NpsPrompt />);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

describe("Painel de segurança", () => {
  beforeEach(() => m.rpc.mockReset());

  it("explica o alerta e marca como normal", async () => {
    const alert = { id: "a1", kind: "self_stamp", day: "2026-12-22", severity: "high", detail: { times: 2 }, created_at: "2026-12-23T03:00:00Z",
                    resolved_at: null, resolution: null, staff: "caixa@loja.com", customer: null };
    m.rpc.mockImplementation((fn: string) => Promise.resolve(fn === "fraud_alerts_list" ? [alert] : true));
    render(<MemoryRouter><Security /></MemoryRouter>);
    expect(await screen.findByText("Selo para si mesmo")).toBeTruthy();
    expect(screen.getByText("caixa@loja.com gerou e usou o próprio QR 2 vezes.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "É normal" }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("resolve_fraud_alert", { p_id: "a1", p_resolution: "ok" }));
  });
});

describe("Clientes em risco", () => {
  beforeEach(() => m.rpc.mockReset());

  it("lista com ritmo e leva à campanha de volta", async () => {
    m.rpc.mockResolvedValue({
      summary: { em_risco: 1, campeao: 2 }, value_at_risk: 120,
      customers: [{ customer_id: "c1", full_name: "Ana", visits: 4, recency_days: 40, avg_gap_days: 7, spend: 120, balance: 3, risk_score: 100, segment: "em_risco" }]
    });
    render(<MemoryRouter><AtRisk /></MemoryRouter>);
    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(screen.getByText("vinha a cada 7 dias")).toBeTruthy();
    expect(screen.getByText("26 dias além do esperado")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Chamar de volta \(1\)/ }).getAttribute("href")).toBe("/restaurant/campanhas?publico=at_risk");
  });
});
