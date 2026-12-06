import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const k of ["select", "eq", "gt", "order"]) chain[k] = () => chain;
  chain.limit = async () => ({ data: [], error: null });
  const channel = { on: () => channel, subscribe: () => channel };
  return { rpc: vi.fn(), supabase: { from: () => chain, channel: () => channel, removeChannel: vi.fn() } };
});
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: m.supabase }));
vi.mock("@/lib/restaurantData", () => ({ loadNames: async () => ({}) }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1" } }) }));
vi.mock("@/components/QRScanner", () => ({
  QRScanner: ({ onResult }: { onResult: (t: string) => void }) => <button onClick={() => onResult("RESG01")}>simular leitura</button>
}));

import ValidateRedemption from "@/pages/restaurant/ValidateRedemption";

const open = () => render(<MemoryRouter><ValidateRedemption /></MemoryRouter>);

describe("Validar resgate", () => {
  beforeEach(() => m.rpc.mockReset());

  it("confirmação mostra o prêmio e o cliente", async () => {
    m.rpc.mockResolvedValue({ ok: true, reward_name: "Café grátis", stamps_cost: 10, balance: 2, customer_name: "Ana" });
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Ana")).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("confirm_redemption", { p_code: "RESG01" });
  });

  it("leituras repetidas enquanto confirma geram uma só chamada", async () => {
    let done!: (v: unknown) => void;
    m.rpc.mockReturnValue(new Promise((r) => (done = r)));
    open();
    const btn = screen.getByText("simular leitura");
    btn.click(); btn.click(); btn.click();
    expect(m.rpc).toHaveBeenCalledTimes(1);
    done({ ok: false, error: "already_used" });
    expect(await screen.findByText("Resgate já confirmado")).toBeTruthy();
  });

  it("sem selos suficientes diz quantos faltam", async () => {
    m.rpc.mockResolvedValue({ ok: false, error: "insufficient_stamps", missing: 3 });
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Selos insuficientes")).toBeTruthy();
    expect(screen.getByText(/Faltam 3 selos/i)).toBeTruthy();
  });

  it("resgate expirado pede um novo ao cliente", async () => {
    m.rpc.mockResolvedValue({ ok: false, error: "expired" });
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Resgate expirado")).toBeTruthy();
  });

  it("código digitado precisa de 4+ caracteres", async () => {
    m.rpc.mockResolvedValue({ ok: false, error: "not_found" });
    open();
    await userEvent.click(screen.getByText("Digitar código"));
    const input = screen.getByLabelText("Código do resgate");
    await userEvent.type(input, "ab{Enter}");
    expect(m.rpc).not.toHaveBeenCalled();
    await userEvent.type(input, "c123{Enter}");
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("confirm_redemption", { p_code: "ABC123" }));
  });
});
