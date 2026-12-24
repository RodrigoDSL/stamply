import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => ({
  load: vi.fn(),
  csv: vi.fn(),
  auth: { restaurant: { id: "r1", name: "Café Teste", timezone: "America/Sao_Paulo" } }
}));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => m.auth }));
vi.mock("@/lib/reportData", () => ({ loadReportInput: m.load }));
vi.mock("@/lib/csv", () => ({ downloadCsv: m.csv }));

import Reports from "@/pages/restaurant/Reports";

const today = new Date().toISOString();

describe("Relatórios", () => {
  beforeEach(() => {
    m.load.mockReset(); m.csv.mockReset();
    m.load.mockResolvedValue({
      movements: [{ customer_id: "a", kind: "earn", delta: 2, created_at: today }, { customer_id: "a", kind: "birthday", delta: 1, created_at: today }],
      sales: [{ amount: "40", stamps: 2, used_at: today }],
      redemptions: [{ reward_name: "Café", stamps_cost: 5, status: "confirmed", confirmed_at: today }],
      campaigns: [{ title: "Promo de inverno", channel: "email", sent_at: today, recipients_count: 12, email_sent: 9, email_failed: 3 }],
      firstVisits: [{ customer_id: "a", first_visit_at: "2025-01-01T12:00:00Z" }]
    });
  });

  it("mostra os totais, a recompensa e a campanha do período", async () => {
    render(<Reports />);
    expect(await screen.findByText("Promo de inverno")).toBeTruthy();
    expect(screen.getByText(/1 de bônus/)).toBeTruthy();
    expect(screen.getByText(/0 novos · 1 voltou/)).toBeTruthy();
    expect(screen.getByText(/9 e-mails, 3 falharam/)).toBeTruthy();
    expect(m.load).toHaveBeenCalledWith("r1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), "America/Sao_Paulo");
  });

  it("trocar para 7 dias busca outro período", async () => {
    render(<Reports />);
    await screen.findByText("Promo de inverno");
    const [, from30] = m.load.mock.calls[0];
    await userEvent.click(screen.getByText("7 dias"));
    const last = m.load.mock.calls.at(-1)!;
    expect(last[1] > from30).toBe(true);
  });

  it("exporta CSV com uma linha por dia", async () => {
    render(<Reports />);
    await screen.findByText("Promo de inverno");
    await userEvent.click(screen.getByRole("button", { name: "CSV" }));
    const [name, headers, rows] = m.csv.mock.calls[0];
    expect(name).toMatch(/^stamply-relatorio-.*\.csv$/);
    expect(headers[0]).toBe("Dia");
    expect(rows).toHaveLength(30);
  });
});
