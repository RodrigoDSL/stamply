import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn(), notify: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));
vi.mock("@/lib/push", () => ({ notifyRewardUnlocked: m.notify }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "cli-1" } }) }));
vi.mock("@/components/QRScanner", () => ({
  QRScanner: ({ onResult }: { onResult: (t: string) => void }) => <button onClick={() => onResult("QR-LIDO")}>simular leitura</button>
}));
vi.mock("@/components/PushPrompt", () => ({ PushPrompt: () => null }));
vi.mock("@/components/InstallApp", () => ({ InstallInvite: () => null }));

import Scan from "@/pages/customer/Scan";

const ok = (over = {}) => ({
  ok: true, stamps_added: 1, balance: 3, stamps_required: 10,
  restaurant: { id: "r1", name: "Café do Zé", brand_color: "#f00" },
  reward_unlocked: false, unlocked_rewards: [], next_reward: { name: "Café grátis", missing: 7 }, ...over
});

const open = (path = "/app/escanear") => render(<MemoryRouter initialEntries={[path]}><Scan /></MemoryRouter>);

describe("Escanear QR de venda", () => {
  beforeEach(() => { m.rpc.mockReset(); m.notify.mockReset(); });

  it("leitura válida mostra os selos e o saldo, e marca o primeiro selo", async () => {
    m.rpc.mockResolvedValue(ok());
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Agora você tem 3 de 10 selos")).toBeTruthy();
    expect(screen.getByText(/em Café do Zé/)).toBeTruthy();
    expect(m.rpc).toHaveBeenCalledWith("claim_sale_qr", { p_code: "QR-LIDO" });
    expect(localStorage.getItem("stamply.hasStamp")).toBe("1");
    expect(m.notify).not.toHaveBeenCalled();
  });

  it("selos de bônus aparecem separados dos selos da compra", async () => {
    m.rpc.mockResolvedValue(ok({ stamps_added: 1, bonus_stamps: 2 }));
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("+1 selo")).toBeTruthy();
    expect(screen.getByText("+2 selos de bônus")).toBeTruthy();
  });

  it("prêmio liberado mostra a recompensa e dispara o aviso", async () => {
    m.rpc.mockResolvedValue(ok({ reward_unlocked: true, unlocked_rewards: [{ id: "w", name: "Café grátis", stamps_cost: 10 }], next_reward: null }));
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Recompensa liberada!")).toBeTruthy();
    expect(m.notify).toHaveBeenCalledWith("cli-1", "r1");
  });

  it.each([
    ["expired", "QR Code expirado"],
    ["already_used", "QR Code já utilizado"],
    ["not_found", "QR Code não encontrado"],
    ["inactive", "QR Code inativo"]
  ])("erro %s mostra mensagem própria", async (code, title) => {
    m.rpc.mockResolvedValue({ ok: false, error: code });
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText(title)).toBeTruthy();
    expect(localStorage.getItem("stamply.hasStamp")).toBeNull();
  });

  it("QR já usado pela própria pessoa tranquiliza em vez de acusar", async () => {
    m.rpc.mockResolvedValue({ ok: false, error: "already_used", used_by_you: true });
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Você já recebeu estes selos")).toBeTruthy();
  });

  it("falha de rede vira mensagem simples", async () => {
    m.rpc.mockRejectedValue(new Error("Failed to fetch"));
    open();
    await userEvent.click(screen.getByText("simular leitura"));
    expect(await screen.findByText("Sem conexão. Verifique a internet.")).toBeTruthy();
  });

  it("código digitado só é enviado com 6+ caracteres e vai em maiúsculas", async () => {
    m.rpc.mockResolvedValue(ok());
    open();
    await userEvent.click(screen.getByText("Digitar código"));
    const input = screen.getByLabelText(/Código de 8 caracteres/);
    const btn = screen.getByRole("button", { name: "Receber selos" }) as HTMLButtonElement;
    await userEvent.type(input, "abc");
    expect(btn.disabled).toBe(true);
    await userEvent.type(input, "d2345");
    await userEvent.click(btn);
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("claim_sale_qr", { p_code: "ABCD2345" }));
  });

  it("link do QR (?c=) é lido sozinho ao abrir", async () => {
    m.rpc.mockResolvedValue(ok());
    open("/app/escanear?c=LINK1234");
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("claim_sale_qr", { p_code: "LINK1234" }));
  });
});
