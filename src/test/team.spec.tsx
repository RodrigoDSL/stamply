import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ role: "staff", people: [] as unknown[], login: vi.fn(), save: vi.fn(), out: vi.fn(), activity: [] as unknown[] }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/components/StaffSection", () => ({ StaffSection: () => <p>Com login próprio</p> }));
vi.mock("@/lib/supabase", () => ({
  supabase: {},
  rpc: async (fn: string, args: unknown) => fn === "counter_people_list" ? m.people : fn === "counter_login" ? m.login(args) : fn === "counter_logout" ? m.out(args)
    : fn === "save_counter_person" ? m.save(args) : fn === "team_activity" ? m.activity : null
}));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ role: m.role, restaurant: { id: "r1", name: "Café" } }) }));

import { PinGate, PinSetup } from "@/components/PinGate";
import Team from "@/pages/restaurant/Team";
import { counterSession, IDLE_MS, pinStore, setPinStore } from "@/lib/counter";

const ok = { ok: true, id: "p1", name: "Bruna", token: "tk", expires_at: new Date(Date.now() + 3600_000).toISOString() };
const gate = (path = "/restaurant/qr-venda", inside = <p>Tela do caixa</p>) => render(<MemoryRouter initialEntries={[path]}><PinGate>{inside}</PinGate></MemoryRouter>);
const type = async (pin: string) => { for (const d of pin) await userEvent.click(screen.getByRole("button", { name: d })); };

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  m.role = "staff"; m.people = [{ id: "p1", name: "Bruna", locked: false }, { id: "p2", name: "Caio", locked: true }]; m.activity = [];
  m.login.mockReset(); m.save.mockReset(); m.out.mockReset(); m.out.mockResolvedValue(null);
});

describe("PIN no balcão", () => {
  it("aparelho sem PIN ligado funciona como antes", () => {
    gate();
    expect(screen.getByText("Tela do caixa")).toBeTruthy();
  });

  it("pede a pessoa e o PIN; errou, avisa e deixa tentar de novo; trocar volta aos nomes", async () => {
    setPinStore("r1");
    m.login.mockResolvedValueOnce({ ok: false, error: "wrong_pin", left: 4 }).mockResolvedValueOnce(ok);
    gate();
    expect(screen.queryByText("Tela do caixa")).toBeNull();
    expect(await screen.findByText("Bloqueado")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Bruna" }));
    await type("0000");
    expect(await screen.findByText("PIN errado. Restam 4 tentativas.")).toBeTruthy();
    await type("7391");
    expect(await screen.findByText("Tela do caixa")).toBeTruthy();
    expect(m.login).toHaveBeenLastCalledWith({ p_person: "p1", p_pin: "7391" });
    expect(counterSession()?.token).toBe("tk");
    await userEvent.click(screen.getByRole("button", { name: "Trocar pessoa" }));
    expect(await screen.findByText("Quem está no caixa?")).toBeTruthy();
    expect(m.out).toHaveBeenCalledWith({ p_token: "tk" });
    expect(counterSession()).toBeNull();
  });

  it("parado volta aos nomes, menos com um QR esperando o cliente", async () => {
    setPinStore("r1");
    sessionStorage.setItem("stamply.counter.person", JSON.stringify({ ...ok, store: "r1" }));
    vi.useFakeTimers();
    try {
      const v = gate(undefined, <p data-counter-busy>QR na tela</p>);
      act(() => { vi.advanceTimersByTime(IDLE_MS + 10_000); });
      expect(screen.getByText("QR na tela")).toBeTruthy();
      v.rerender(<MemoryRouter initialEntries={["/restaurant/qr-venda"]}><PinGate><p>Tela do caixa</p></PinGate></MemoryRouter>);
      act(() => { vi.advanceTimersByTime(IDLE_MS + 10_000); });
      expect(screen.queryByText("Tela do caixa")).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("caixa não desliga o PIN; dono desliga", async () => {
    setPinStore("r1");
    const v = gate();
    await screen.findByRole("button", { name: "Bruna" });
    expect(screen.queryByText("Parar de pedir PIN neste aparelho")).toBeNull();
    v.unmount();
    m.role = "restaurant";
    gate();
    await userEvent.click(await screen.findByText("Parar de pedir PIN neste aparelho"));
    expect(pinStore()).toBeNull();
    expect(screen.getByText("Tela do caixa")).toBeTruthy();
  });

  it("Modo Caixa liga o PIN no aparelho", async () => {
    render(<MemoryRouter><PinSetup /></MemoryRouter>);
    await userEvent.click(await screen.findByRole("button", { name: "Pedir PIN neste aparelho" }));
    expect(pinStore()).toBe("r1");
  });
});

describe("Página Equipe", () => {
  it("dono cadastra pessoa; gerente só vê a atividade", async () => {
    m.role = "restaurant";
    m.save.mockResolvedValue({ ok: true });
    m.activity = [{ key: "p1", name: "Bruna", day: "2026-12-24", stamps: 3, sales: 1, rewards: 2, alerts: 1 }];
    const v = render(<MemoryRouter><Team /></MemoryRouter>);
    expect(await screen.findByText("3 selos em 1 venda, 2 resgates")).toBeTruthy();
    expect(screen.getByText("1 alerta")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar pessoa" }));
    fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Davi" } });
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "82a64" } });
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(m.save).toHaveBeenCalledWith({ p_id: null, p_name: "Davi", p_pin: "8264" }));
    v.unmount();
    m.role = "manager";
    render(<MemoryRouter><Team /></MemoryRouter>);
    expect(await screen.findByText("Atividade por pessoa")).toBeTruthy();
    expect(screen.queryByText("Balcão com PIN")).toBeNull();
    expect(screen.queryByText("Com login próprio")).toBeNull();
  });
});
