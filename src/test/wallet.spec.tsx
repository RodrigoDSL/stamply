import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const m = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { functions: { invoke: m.invoke } } }));

import { GoogleWalletButton } from "@/components/GoogleWalletButton";
import { refreshWallet, syncWallet, syncWalletCard, syncWalletIfChanged } from "@/lib/wallet";

beforeEach(() => { m.invoke.mockReset(); vi.stubEnv("VITE_GOOGLE_WALLET", "1"); });

describe("Google Wallet", () => {
  it("botão pede o link e abre o Google", async () => {
    m.invoke.mockResolvedValue({ data: { ok: true, url: "https://pay.google.com/gp/v/save/abc" }, error: null });
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<GoogleWalletButton restaurantId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ao Google Wallet" }));
    await waitFor(() => expect(open).toHaveBeenCalledWith("https://pay.google.com/gp/v/save/abc", "_blank", "noopener"));
    expect(m.invoke).toHaveBeenCalledWith("wallet-google", { body: { action: "save", restaurant_id: "r1" } });
  });

  it("503 (carteira não configurada) esconde o botão", async () => {
    m.invoke.mockResolvedValue({ data: null, error: { context: { status: 503 } } });
    render(<GoogleWalletButton restaurantId="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ao Google Wallet" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Adicionar ao Google Wallet" })).toBeNull());
  });

  it("sem a chave de ativação o botão não aparece", () => {
    vi.stubEnv("VITE_GOOGLE_WALLET", "");
    render(<GoogleWalletButton restaurantId="r1" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("caixa pede a atualização pelo cartão lido, sem lançar erro", async () => {
    m.invoke.mockRejectedValue(new Error("rede"));
    expect(() => syncWalletCard("r1", "ab12")).not.toThrow();
    await Promise.resolve();
    expect(m.invoke).toHaveBeenCalledWith("wallet-google", { body: { action: "sync_card", restaurant_id: "r1", card: "ab12" } });
  });

  it("sync nunca lança erro", async () => {
    m.invoke.mockRejectedValue(new Error("rede"));
    expect(() => syncWallet("r1")).not.toThrow();
    await Promise.resolve();
    expect(m.invoke).toHaveBeenCalledWith("wallet-google", { body: { action: "sync", restaurant_id: "r1" } });
  });

  it("troca de código: diz se o cartão salvo foi atualizado", async () => {
    m.invoke.mockResolvedValueOnce({ data: { ok: true, synced: true, failed: 0 }, error: null });
    expect(await refreshWallet("r1")).toBe(true);
    m.invoke.mockResolvedValueOnce({ data: { ok: true, synced: false, failed: 1 }, error: null });
    expect(await refreshWallet("r1")).toBe(false);
    m.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 502 } } });
    expect(await refreshWallet("r1")).toBe(false);
    m.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 503 } } }); // carteira não configurada
    expect(await refreshWallet("r1")).toBe(true);
    m.invoke.mockRejectedValueOnce(new Error("rede"));
    expect(await refreshWallet("r1")).toBe(false);
  });

  it("loja mudou a cartela: atualiza uma vez por mudança e repete se falhar", async () => {
    localStorage.clear();
    m.invoke.mockResolvedValueOnce({ data: { ok: true, failed: 1 }, error: null });
    await syncWalletIfChanged("u1", "r1", "1/3");
    m.invoke.mockResolvedValue({ data: { ok: true, failed: 0 }, error: null });
    await syncWalletIfChanged("u1", "r1", "1/3");
    expect(m.invoke).toHaveBeenCalledTimes(2);
    await syncWalletIfChanged("u1", "r1", "1/3");
    expect(m.invoke).toHaveBeenCalledTimes(2);
    await syncWalletIfChanged("u1", "r1", "1/10");
    expect(m.invoke).toHaveBeenCalledTimes(3);
    expect(m.invoke).toHaveBeenLastCalledWith("wallet-google", { body: { action: "sync", restaurant_id: "r1" } });
  });
});
