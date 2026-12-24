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

const TOKEN = "0b6c1c2e111122223333444455556666";
const card = (over: object = {}) => ({
  ok: true, kind: "card", customer_name: "Ana", balance: 4, tier: "silver", stamped_today: false, visits_limit: 1,
  rewards: [{ id: "w1", name: "Café", stamps_cost: 4, block: null }], pending: [], ...over
});
const redemption = { ok: true, kind: "redemption", code: "RESG01", reward_name: "Café grátis", stamps_cost: 10, balance: 12, customer_name: "Ana" };
/** Responde por função do banco. */
const db = (map: Record<string, unknown>) => m.rpc.mockImplementation(async (fn: string) => map[fn] ?? { ok: false, error: "x" });
const called = () => m.rpc.mock.calls.map((c) => c[0]);
const scan = async (text: string) => { m.scan.text = text; open(); await userEvent.click(screen.getByText("simular leitura")); };
const type = async (text: string) => {
  open();
  await userEvent.click(screen.getByText("Digitar código"));
  await userEvent.type(screen.getByLabelText("Código do cliente"), text + "{Enter}");
};

beforeEach(() => { m.rpc.mockReset(); w.syncWalletCard.mockReset(); m.scan.text = "RESG01"; });

describe("Validar resgate: QR ou código de resgate", () => {
  it("ler só mostra o pedido; o desconto exige o clique de confirmar", async () => {
    db({ scan_counter_code: redemption, confirm_redemption: { ok: true, reward_name: "Café grátis", stamps_cost: 10, balance: 2, customer_name: "Ana" } });
    await scan("https://x.app/r/0b6c1c2e-1111-2222-3333-444455556666");
    expect(await screen.findByText("Café grátis")).toBeTruthy();
    expect(called()).toEqual(["scan_counter_code"]); // nada foi descontado
    await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate" }));
    expect(await screen.findByText("Resgate confirmado")).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("confirm_redemption", { p_code: "RESG01" });
  });

  it("vale de campanha também espera a confirmação", async () => {
    db({ scan_counter_code: { ...redemption, kind: "voucher", code: "VALE234", stamps_cost: 0 }, confirm_campaign_voucher: { ok: true, voucher: true, reward_name: "Café grátis", stamps_cost: 0, balance: 0, customer_name: "Ana" } });
    await type("vale234");
    expect(await screen.findByText("Nenhum selo será descontado.")).toBeTruthy();
    expect(called()).toEqual(["scan_counter_code"]);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate" }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("confirm_campaign_voucher", { p_code: "VALE234" }));
  });

  it("leituras repetidas geram uma só chamada", async () => {
    let done!: (v: unknown) => void;
    m.rpc.mockReturnValue(new Promise((r) => (done = r)));
    open();
    const btn = screen.getByText("simular leitura");
    btn.click(); btn.click(); btn.click();
    expect(m.rpc).toHaveBeenCalledTimes(1);
    done({ ok: false, error: "already_used" });
    expect(await screen.findByText("Resgate já confirmado")).toBeTruthy();
  });

  it("sem selos suficientes na confirmação diz quantos faltam", async () => {
    db({ scan_counter_code: redemption, confirm_redemption: { ok: false, error: "insufficient_stamps", missing: 3 } });
    await scan("RESG01");
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar resgate" }));
    expect(await screen.findByText("Selos insuficientes")).toBeTruthy();
    expect(screen.getByText(/Faltam 3 selos/i)).toBeTruthy();
  });
});

describe("Validar resgate: mensagens de erro", () => {
  it.each([
    ["code_not_found", "Código não encontrado"], ["not_found", "Resgate não encontrado"], ["other_store", "Código de outra loja"],
    ["card_replaced", "Este código foi trocado"], ["expired", "Resgate expirado"]
  ])("%s mostra \"%s\"", async (error, title) => {
    db({ scan_counter_code: { ok: false, error } });
    await type("k7m2p9q");
    expect((await screen.findByRole("alert")).textContent).toContain(title);
  });

  it("código curto demais avisa em vez de ficar parado", async () => {
    await type("ab");
    expect((await screen.findByRole("alert")).textContent).toContain("Código incompleto");
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("QR desconhecido e cartão antigo não consultam o banco", async () => {
    await scan("https://google.com");
    expect(await screen.findByText("QR não reconhecido")).toBeTruthy();
    m.scan.text = "https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf";
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await userEvent.click(await screen.findByText("simular leitura"));
    expect(await screen.findByText("Cartão desatualizado")).toBeTruthy();
    expect(m.rpc).not.toHaveBeenCalled();
  });
});

describe("Validar resgate: cartão do cliente", () => {
  it("mostra nome, saldo e nível; dar selos pede confirmação", async () => {
    db({ scan_counter_code: card(), give_stamp_from_card: { ok: true, balance: 7, stamps_added: 3, customer_name: "Ana" } });
    await scan(TOKEN);
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("scan_counter_code", { p_text: TOKEN, p_source: "camera" });
    expect(screen.getByText(/Saldo: 4 selos/)).toBeTruthy();
    expect(screen.getByText(/Prata/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Mais um selo" }));
    await userEvent.click(screen.getByRole("button", { name: "Mais um selo" }));
    await userEvent.click(screen.getByRole("button", { name: "Dar 3 selos" }));
    expect(called()).toEqual(["scan_counter_code"]);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar selos" }));
    expect(await screen.findByText("3 selos dados")).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("give_stamp_from_card", { p_text: TOKEN, p_stamps: 3 });
    expect(w.syncWalletCard).toHaveBeenCalledWith("r1", TOKEN);
  });

  it("código curto digitado abre o mesmo cartão", async () => {
    db({ scan_counter_code: card() });
    await type("k7m 2p9q");
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("scan_counter_code", { p_text: "k7m 2p9q", p_source: "typed" });
  });

  it("resgatar prêmio pelo cartão só desconta depois de confirmar", async () => {
    db({ scan_counter_code: card(), redeem_from_card: { ok: true, reward_name: "Café", stamps_cost: 4, balance: 0, customer_name: "Ana" } });
    await scan(TOKEN);
    await userEvent.click(await screen.findByRole("button", { name: "Resgatar Café" }));
    expect(screen.getByText(/Serão descontados 4 selos/)).toBeTruthy();
    expect(called()).toEqual(["scan_counter_code"]);
    await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate" }));
    expect(await screen.findByText("Resgate confirmado")).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("redeem_from_card", { p_text: TOKEN, p_reward: "w1" });
    expect(w.syncWalletCard).toHaveBeenCalledWith("r1", TOKEN);
  });

  it("limite do dia esconde o botão; pedido aberto no app não aparece duas vezes", async () => {
    db({
      scan_counter_code: card({ stamped_today: true, pending: [{ code: "QWE234", reward_id: "w1", reward_name: "Café", stamps_cost: 4, expires_at: "" }] }),
      confirm_redemption: { ok: true, reward_name: "Café", stamps_cost: 4, balance: 0, customer_name: "Ana" }
    });
    await scan(TOKEN);
    expect(await screen.findByText(/já usou 1 visita pelo cartão hoje/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Dar/ })).toBeNull();
    expect(screen.getAllByText("Café")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Resgatar Café" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar resgate" }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("confirm_redemption", { p_code: "QWE234" }));
  });
});
