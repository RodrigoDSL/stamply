import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const campaign = {
  id: "c1", restaurant_id: "r1", brand_id: "b1", name: "Acima de R$50", rule_text: "1 selo a cada compra acima de R$50",
  min_amount: 50, weekdays: null, starts_at: null, ends_at: null, goal: 10, reward_name: "Whopper grátis",
  reward_description: null, voucher_days: 30, max_per_customer: null, is_active: true
};
const m = vi.hoisted(() => {
  const tables: Record<string, unknown[]> = {};
  const q = (t: string) => {
    const b: Record<string, unknown> = {};
    for (const k of ["select", "eq", "gt", "in", "order", "limit"]) b[k] = () => b;
    b.maybeSingle = async () => ({ data: null, error: null });
    b.then = (r: (v: unknown) => unknown) => r({ data: tables[t] ?? [], error: null });
    return b;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return { rpc: vi.fn(), tables, supabase: { from: q, channel: () => channel, removeChannel: vi.fn() } };
});
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: m.supabase }));
vi.mock("@/lib/restaurantData", () => ({ loadNames: async () => ({}) }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1", brand_id: "b1", timezone: "America/Sao_Paulo" }, role: "owner" }) }));
vi.mock("@/components/QRScanner", () => ({
  QRScanner: ({ onResult }: { onResult: (t: string) => void }) => <button onClick={() => onResult("VALE123")}>simular leitura</button>
}));

import ValidateRedemption from "@/pages/restaurant/ValidateRedemption";
import SaleQR from "@/pages/restaurant/SaleQR";
import { StoreCampaignCards } from "@/components/StoreCampaignCards";

describe("Cartela de campanha", () => {
  beforeEach(() => {
    m.rpc.mockReset();
    for (const k of Object.keys(m.tables)) delete m.tables[k];
  });

  it("caixa: vale da campanha é usado só depois do clique", async () => {
    m.rpc.mockImplementation(async (fn: string) => fn === "scan_counter_code"
      ? { ok: true, kind: "voucher", code: "VALE123", reward_name: "Whopper grátis", stamps_cost: 0, balance: 0, customer_name: "Ana" }
      : { ok: true, voucher: true, reward_name: "Whopper grátis", stamps_cost: 0, balance: 0, customer_name: "Ana" });
    render(<MemoryRouter><ValidateRedemption /></MemoryRouter>);
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Whopper grátis")).toBeTruthy();
    expect(m.rpc).not.toHaveBeenCalledWith("confirm_campaign_voucher", expect.anything());
    await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate" }));
    expect(await screen.findByText(/nenhum selo descontado/)).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("confirm_campaign_voucher", { p_code: "VALE123" });
  });

  it("caixa: marca a compra na cartela e envia junto com o valor", async () => {
    m.tables.stamp_campaigns = [campaign];
    m.rpc.mockResolvedValue({ ok: true, id: "q1", token: "t", short_code: "ABCDEFGH", stamps: 1, expires_at: new Date(Date.now() + 300000).toISOString(), created_at: new Date().toISOString() });
    render(<MemoryRouter><SaleQR /></MemoryRouter>);
    const opt = await screen.findByRole("button", { name: /Acima de R\$50/ });
    await userEvent.click(opt);
    expect(opt.getAttribute("aria-pressed")).toBe("true");
    await userEvent.type(screen.getByLabelText("Valor da venda (opcional)"), "60");
    await userEvent.click(screen.getByRole("button", { name: /Gerar QR/ }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("create_sale_qr", expect.objectContaining({ p_amount: 60, p_campaign_id: "c1" })));
  });

  it("cliente: vê o progresso e usa o vale ganho", async () => {
    m.tables.stamp_campaigns = [campaign];
    m.tables.campaign_balances = [{ campaign_id: "c1", balance: 7 }];
    m.tables.campaign_vouchers = [{ id: "v1", campaign_id: "c1", restaurant_id: "r1", reward_name: "Whopper grátis", status: "available", code: null, code_expires_at: null, expires_at: new Date(Date.now() + 9e8).toISOString(), used_at: null }];
    m.rpc.mockResolvedValue({ ok: true, code: "ABC1234", code_expires_at: new Date(Date.now() + 9e5).toISOString(), reward_name: "Whopper grátis" });
    render(<StoreCampaignCards brandId="b1" userId="u1" color="#d62300" />);
    expect(await screen.findByText(/Faltam 3 selos/)).toBeTruthy();
    expect(screen.getByText("Você ganhou: Whopper grátis")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Usar" }));
    const d = await screen.findByRole("dialog", { name: "Usar vale" });
    expect(within(d).getByText("ABC1234")).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("use_campaign_voucher", { p_id: "v1" });
  });
});
