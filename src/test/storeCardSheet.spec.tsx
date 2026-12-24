import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => ({ rpc: vi.fn(), refresh: vi.fn(), warning: vi.fn(), qr: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, supabase: {} }));
vi.mock("@/lib/wallet", () => ({ googleWalletOn: () => false, refreshWallet: m.refresh, saveToGoogleWallet: vi.fn() }));
vi.mock("qrcode.react", () => ({ QRCodeSVG: ({ value }: { value: string }) => <div data-testid="qr">{value}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: m.warning } }));

import { StoreCardSheet } from "@/components/StoreCardSheet";

const OLD = { ok: true, token: "a".repeat(32), short_code: "K7M2P9Q" };
const NEW = { ok: true, token: "b".repeat(32), short_code: "X4T8R3W" };
const show = () => render(<StoreCardSheet open onClose={() => undefined} restaurantId="r1" storeName="Café Bom" />);

describe("Meu cartão no app do cliente", () => {
  beforeEach(() => {
    m.rpc.mockReset(); m.refresh.mockReset(); m.warning.mockReset();
    m.refresh.mockResolvedValue(true);
    m.rpc.mockImplementation(async (fn: string) => (fn === "rotate_my_card" ? NEW : OLD));
  });

  it("QR leva só o código do cartão, com o código curto embaixo", async () => {
    show();
    expect((await screen.findByTestId("qr")).textContent).toBe(OLD.token);
    expect(screen.getByTestId("card-code").textContent).toBe("K7M2P9Q");
    expect(m.rpc).toHaveBeenCalledWith("my_store_card", { p_restaurant: "r1" });
  });

  it("trocar o código pede confirmação e atualiza a carteira", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Trocar código" }));
    expect(m.rpc).not.toHaveBeenCalledWith("rotate_my_card", expect.anything());
    await userEvent.click(screen.getByRole("button", { name: "Gerar novo código" }));
    await waitFor(() => expect(screen.getByTestId("card-code").textContent).toBe("X4T8R3W"));
    expect(screen.getByTestId("qr").textContent).toBe(NEW.token);
    expect(m.refresh).toHaveBeenCalledWith("r1");
    expect(m.warning).not.toHaveBeenCalled();
  });

  it("se a carteira não atualizar, avisa o cliente", async () => {
    m.refresh.mockResolvedValue(false);
    show();
    await userEvent.click(await screen.findByRole("button", { name: "Trocar código" }));
    await userEvent.click(screen.getByRole("button", { name: "Gerar novo código" }));
    await waitFor(() => expect(m.warning).toHaveBeenCalled());
  });
});
