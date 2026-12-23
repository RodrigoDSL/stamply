import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => {
  const chain: Record<string, unknown> = {};
  for (const k of ["select", "eq", "gt", "order"]) chain[k] = () => chain;
  chain.limit = async () => ({ data: [], error: null });
  const channel = { on: () => channel, subscribe: () => channel };
  return { scan: { text: "RESG01" }, rpc: vi.fn(), supabase: { from: () => chain, channel: () => channel, removeChannel: vi.fn() } };
});
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: m.supabase }));
vi.mock("@/lib/restaurantData", () => ({ loadNames: async () => ({}) }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1" } }) }));
vi.mock("@/components/QRScanner", () => ({
  QRScanner: ({ onResult }: { onResult: (t: string) => void }) => <button onClick={() => onResult(m.scan.text)}>simular leitura</button>
}));

const w = vi.hoisted(() => ({ syncWalletCard: vi.fn() }));
vi.mock("@/lib/wallet", () => w);

import ValidateRedemption from "@/pages/restaurant/ValidateRedemption";

const open = () => render(<MemoryRouter><ValidateRedemption /></MemoryRouter>);

describe("Validar resgate", () => {
  beforeEach(() => { m.rpc.mockReset(); w.syncWalletCard.mockReset(); m.scan.text = "RESG01"; });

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

  describe("QR do cartão da carteira", () => {
    const CARD = "https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf?cartao=ab12";

    it("abre o cliente com saldo e resgate pendente; dar selo pede confirmação", async () => {
      m.scan.text = CARD;
      m.rpc.mockImplementation(async (fn: string) =>
        fn === "lookup_wallet_card"
          ? { ok: true, customer_name: "Ana", balance: 4, stamped_today: false, pending: [{ code: "QWE123", reward_name: "Café", expires_at: new Date(Date.now() + 6e5).toISOString() }] }
          : fn === "give_stamp_from_card" ? { ok: true, balance: 5, customer_name: "Ana" } : { ok: false, error: "x" });
      open();
      await userEvent.click(screen.getByText("simular leitura"));
      expect(await screen.findByText("Ana")).toBeTruthy();
      expect(m.rpc).toHaveBeenCalledWith("lookup_wallet_card", { p_text: CARD });
      expect(m.rpc).not.toHaveBeenCalledWith("confirm_redemption", expect.anything());
      expect(screen.getByText(/4 selos/)).toBeTruthy();
      expect(screen.getByText("Café")).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Dar 1 selo" }));
      expect(m.rpc).not.toHaveBeenCalledWith("give_stamp_from_card", expect.anything()); // só depois de confirmar
      await userEvent.click(screen.getByRole("button", { name: "Confirmar selo" }));
      expect(await screen.findByText("Selo dado")).toBeTruthy();
      expect(m.rpc).toHaveBeenCalledWith("give_stamp_from_card", { p_text: CARD });
      expect(w.syncWalletCard).toHaveBeenCalledWith("r1", CARD); // cartão no celular do cliente
    });

    it("resgate pendente do cliente confirma pelo código", async () => {
      m.scan.text = CARD;
      m.rpc.mockImplementation(async (fn: string) =>
        fn === "lookup_wallet_card"
          ? { ok: true, customer_name: "Ana", balance: 4, stamped_today: true, pending: [{ code: "QWE123", reward_name: "Café", expires_at: new Date(Date.now() + 6e5).toISOString() }] }
          : { ok: true, reward_name: "Café", stamps_cost: 4, balance: 0, customer_name: "Ana" });
      open();
      await userEvent.click(screen.getByText("simular leitura"));
      await screen.findByText("Ana");
      expect(screen.getByText(/já ganhou o selo pelo cartão hoje/i)).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate de Café" }));
      expect(await screen.findByText("Resgate confirmado")).toBeTruthy();
      expect(m.rpc).toHaveBeenCalledWith("confirm_redemption", { p_code: "QWE123" });
      expect(w.syncWalletCard).toHaveBeenCalledWith("r1", CARD);
    });

    it("cartão de outra loja", async () => {
      m.scan.text = CARD;
      m.rpc.mockResolvedValue({ ok: false, error: "other_store" });
      open();
      await userEvent.click(screen.getByText("simular leitura"));
      expect(await screen.findByText("Este QR é de outra loja")).toBeTruthy();
    });

    it("QR desconhecido não consulta o banco", async () => {
      m.scan.text = "https://google.com";
      open();
      await userEvent.click(screen.getByText("simular leitura"));
      expect(await screen.findByText("QR não reconhecido")).toBeTruthy();
      expect(m.rpc).not.toHaveBeenCalled();
    });

    it("cartão antigo sem código pede para adicionar de novo", async () => {
      m.scan.text = "https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf";
      open();
      await userEvent.click(screen.getByText("simular leitura"));
      expect(await screen.findByText("Cartão desatualizado")).toBeTruthy();
      expect(m.rpc).not.toHaveBeenCalled();
    });
  });
});
