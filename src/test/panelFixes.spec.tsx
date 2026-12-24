import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const REST = {
  id: "r1", name: "Café", slug: "cafe", category: "Cafeterias", brand_color: "#FF7A00", timezone: "America/Sao_Paulo", is_active: true,
  cep: null, address: null, city: null, phone: null, instagram: null, description: null, latitude: null, longitude: null,
  opening_hours: null, opening_schedule: null, logo_url: null, cover_url: null, monthly_stamp_goal: undefined
};
const m = vi.hoisted(() => {
  const st = { tables: {} as Record<string, unknown[]>, fail: false, updates: [] as [string, unknown][], deletes: 0, restaurant: null as unknown };
  const from = (t: string) => {
    const b: Record<string, unknown> = {};
    for (const k of ["select", "eq", "neq", "is", "in", "gt", "gte", "lt", "lte", "order", "limit", "range"]) b[k] = () => b;
    b.update = (v: unknown) => { st.updates.push([t, v]); return b; };
    b.delete = () => { st.deletes++; return b; };
    const one = () => ({ data: st.tables[t]?.[0] ?? null, error: null });
    b.maybeSingle = async () => one();
    b.then = (r: (v: unknown) => unknown) => r(st.fail ? { data: null, error: new Error("falha") } : { data: st.tables[t] ?? [], error: null, count: 0 });
    return b;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return { st, rpc: vi.fn(), rpcAll: vi.fn(), refresh: vi.fn(), supabase: { from, channel: () => channel, removeChannel: () => {} } };
});
vi.mock("@/lib/supabase", () => ({ rpc: m.rpc, rpcAll: m.rpcAll, supabase: m.supabase }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: m.st.restaurant, role: "manager", user: { email: "a@b.c" }, refresh: m.refresh, signOut: vi.fn() }) }));

import Settings from "@/pages/restaurant/Settings";
import Rewards from "@/pages/restaurant/Rewards";
import Customers from "@/pages/restaurant/Customers";
import Dashboard from "@/pages/restaurant/Dashboard";
import CashierMode from "@/pages/restaurant/CashierMode";
import SaleQR from "@/pages/restaurant/SaleQR";

const show = (el: JSX.Element) => render(<MemoryRouter>{el}</MemoryRouter>);
const reward = (id: string, name: string, stamps_cost: number) => ({ id, restaurant_id: "r1", program_id: "p1", name, description: null, stamps_cost, stock: null, is_active: true, sort_order: 1, image_url: null });

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  m.rpc.mockReset(); m.rpcAll.mockReset();
  Object.assign(m.st, { fail: false, updates: [], deletes: 0, restaurant: { ...REST } });
  m.st.tables = {
    restaurants: [{ brand_id: null }],
    loyalty_programs: [{ id: "p1", restaurant_id: "r1", name: "Programa", description: null, stamps_required: 3, is_active: true, is_default: true }],
    rewards: [reward("a", "Café grátis", 5), reward("b", "Bolo", 10)]
  };
});

describe("Horário de funcionamento", () => {
  it("os campos de hora aparecem em todos os dias, mesmo fechados, e digitar abre o dia", async () => {
    show(<Settings />);
    expect(screen.getAllByLabelText(/: (abre|fecha)$/)).toHaveLength(14);
    fireEvent.change(screen.getByLabelText("Segunda: abre"), { target: { value: "09:30" } });
    expect((screen.getByLabelText("Segunda: abre") as HTMLInputElement).value).toBe("09:30");
    expect((screen.getByLabelText("Segunda: fecha") as HTMLInputElement).value).toBe("18:00");
    fireEvent.click(screen.getByRole("button", { name: /todos os dias/ }));
    expect((screen.getByLabelText("Domingo: abre") as HTMLInputElement).value).toBe("09:30");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(m.st.updates[0]?.[1]).toMatchObject({ opening_hours: "Todos os dias, 09:30–18:00" }));
  });

  it("logo nova não apaga o que ainda não foi salvo", () => {
    const v = show(<Settings />);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Café Novo" } });
    m.st.restaurant = { ...REST, logo_url: "https://x/logo.png" };
    v.rerender(<MemoryRouter><Settings /></MemoryRouter>);
    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Café Novo");
  });
});

describe("Recompensas", () => {
  it("a prévia usa a cartela configurada, como no app, e o próximo prêmio só no texto", async () => {
    show(<Rewards />);
    const slider = await screen.findByLabelText("Simular selos");
    expect(slider.getAttribute("max")).toBe("10");
    fireEvent.change(slider, { target: { value: "3" } });
    expect(screen.getByText("3/3")).toBeTruthy();
    expect(screen.getByText("Faltam 2 selos para Café grátis")).toBeTruthy();
    fireEvent.change(slider, { target: { value: "7" } });
    expect(screen.getByText("7")).toBeTruthy(); // mais selos que espaços: só o saldo
    expect(screen.getByText("Faltam 3 selos para Bolo")).toBeTruthy();
  });

  it("prêmio maior que a cartela mostra aviso, que some ao aumentar a cartela", async () => {
    show(<Rewards />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("2 recompensas custam até 10 selos, mas a cartela tem só 3 espaços");
    expect(screen.getAllByText("Maior que a cartela")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Selos na cartela"), { target: { value: "5" } });
    expect(screen.getByRole("alert").textContent).toContain("Bolo custa 10 selos, mas a cartela tem só 5 espaços");
    fireEvent.change(screen.getByLabelText("Selos na cartela"), { target: { value: "10" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("excluir pede confirmação", async () => {
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    show(<Rewards />);
    fireEvent.click(await screen.findByLabelText("Editar Bolo"));
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(ask).toHaveBeenCalled();
    expect(m.st.deletes).toBe(0);
    ask.mockRestore();
  });

  it("falha ao carregar não vira 'Nenhuma recompensa'", async () => {
    m.st.fail = true;
    show(<Rewards />);
    expect(await screen.findByText("Não foi possível carregar")).toBeTruthy();
    expect(screen.queryByText("Nenhuma recompensa")).toBeNull();
  });
});

describe("Clientes", () => {
  it("falha mostra erro com nova tentativa", async () => {
    m.rpcAll.mockRejectedValueOnce(new Error("x")).mockResolvedValue([]);
    show(<Customers />);
    expect(await screen.findByText("Não foi possível carregar")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Nenhum cliente ainda")).toBeTruthy();
  });
});

const STATS = {
  ok: true, timezone: "America/Sao_Paulo", active_customers: 1, active_customers_prev: 0, new_customers: 1, return_rate: 0, return_rate_prev: null, visits: 1,
  stamps_issued: 1, stamps_issued_prev: 0, stamps_redeemed: 0, avg_stamps_per_visit: 1, redemptions_confirmed: 0, redemptions_pending: 0, inactive_customers: 0,
  near_reward_customers: 0, by_hour: [0, 4, ...Array(22).fill(0)], by_weekday: Array(7).fill(0), daily: [], top_rewards: []
};

describe("Início", () => {
  it("singular certo, visita de madrugada e selo vencido na atividade", async () => {
    m.rpc.mockImplementation(async (fn: string) => (fn === "get_restaurant_stats" ? STATS : []));
    m.st.tables.stamp_movements = [{ id: "1", customer_id: "c", kind: "adjust", delta: -4, balance_after: 0, created_at: new Date().toISOString() }];
    show(<Dashboard />);
    expect(await screen.findByText("1 novo no período")).toBeTruthy();
    expect(screen.getByText("1 visita")).toBeTruthy();
    expect(screen.getByLabelText("1h: 4 visitas")).toBeTruthy();
    expect(await screen.findByText(/teve 4 selos vencidos/)).toBeTruthy();
  });

  it("falha nos números mostra erro, não carregamento sem fim", async () => {
    m.rpc.mockRejectedValue(new Error("x"));
    show(<Dashboard />);
    expect(await screen.findByText("Não foi possível carregar os números")).toBeTruthy();
  });
});

describe("Caixa", () => {
  it("'Selos dados hoje' soma selos, não lançamentos", async () => {
    m.st.tables.stamp_movements = [{ delta: 3 }, { delta: 2 }];
    show(<CashierMode />);
    const card = (await screen.findByText("Selos dados hoje")).parentElement!;
    await waitFor(() => expect(within(card).getByText("5")).toBeTruthy());
  });

  it("valor com milhar vai inteiro para a venda", async () => {
    m.rpc.mockResolvedValue({ ok: false, error: "x" });
    show(<SaleQR />);
    fireEvent.change(screen.getByLabelText("Valor da venda (opcional)"), { target: { value: "1.234,50" } });
    fireEvent.click(screen.getByRole("button", { name: /Gerar QR/ }));
    await waitFor(() => expect(m.rpc).toHaveBeenCalledWith("create_sale_qr", expect.objectContaining({ p_amount: 1234.5 })));
  });
});
