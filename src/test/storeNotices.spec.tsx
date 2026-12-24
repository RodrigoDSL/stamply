import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ role: "restaurant", list: [] as unknown[], pending: [] as unknown[], seen: vi.fn() }));
vi.mock("@/lib/supabase", () => {
  const b: Record<string, unknown> = {};
  for (const k of ["select", "eq", "gt", "order"]) b[k] = () => b;
  b.limit = async () => ({ data: m.pending });
  const ch = { on: () => ch, subscribe: () => ch };
  return {
    rpc: async (fn: string) => (fn === "store_notices_list" ? m.list : m.seen(fn)),
    supabase: { from: () => b, channel: () => ch, removeChannel: () => {} }
  };
});
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ role: m.role, restaurant: { id: "r1" } }) }));

import { NoticesBell, WaitingRedemptions } from "@/components/StoreNotices";
import StoreNoticesPage from "@/pages/restaurant/StoreNoticesPage";

const n = (id: string, unread: boolean) => ({ id, kind: "low_stock", title: "Prêmio acabando", body: `Restam 5 de ${id}.`, url: "/restaurant/recompensas", created_at: new Date().toISOString(), unread });
beforeEach(() => { m.role = "restaurant"; m.list = [n("Bolo", true), n("Café", false)]; m.pending = []; m.seen.mockReset(); m.seen.mockResolvedValue(null); });

describe("Avisos da loja", () => {
  it("sino conta só os novos e zera ao abrir a tela", async () => {
    render(<MemoryRouter><NoticesBell /><StoreNoticesPage /></MemoryRouter>);
    expect(await screen.findByText("Restam 5 de Bolo.")).toBeTruthy();
    expect(screen.getAllByText("Novo")).toHaveLength(1);
    await waitFor(() => expect(m.seen).toHaveBeenCalledWith("mark_store_notices_seen"));
    expect(await screen.findByRole("link", { name: "Avisos" })).toBeTruthy();
  });

  it("caixa não tem sino", () => {
    m.role = "staff";
    render(<MemoryRouter><NoticesBell /></MemoryRouter>);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("balcão mostra os resgates esperando e leva a validar", async () => {
    m.pending = [{ id: "1", reward_name: "Café", expires_at: "" }, { id: "2", reward_name: "Bolo", expires_at: "" }];
    render(<MemoryRouter><WaitingRedemptions /></MemoryRouter>);
    expect(await screen.findByText("2 resgates esperando")).toBeTruthy();
    expect(screen.getByText("Café, Bolo")).toBeTruthy();
    expect(screen.getByRole("status").getAttribute("href")).toBe("/restaurant/validar");
  });
});
