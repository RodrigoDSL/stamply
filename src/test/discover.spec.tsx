import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const rw = (id: string, name: string, cost: number) => ({ id, name, stamps_cost: cost, stock: null, image_url: null, is_active: true, program_id: "p", restaurant_id: "r", description: null, sort_order: 0 });
const store = (id: string, name: string, category: string, rewards: ReturnType<typeof rw>[], balance: number | null) => ({
  restaurant: { id, slug: id, name, category, brand_color: "#d62300", city: null, latitude: null, longitude: null, opening_schedule: null, timezone: "America/Sao_Paulo", logo_url: null, cover_url: null },
  program: { id: "p" + id, stamps_required: 10 },
  rewards,
  balance: balance === null ? null : { balance, last_visit_at: null }
});

const m = vi.hoisted(() => ({ stores: vi.fn(), show: vi.fn() }));
vi.mock("@/lib/customerData", async (orig) => ({ ...(await orig<object>()), loadStores: m.stores, loadShowcase: m.show }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1" }, profile: { full_name: "Ana Souza" } }) }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<object>()), useOutletContext: () => ({ unread: 0 }) }));
vi.mock("@/lib/geo", async (orig) => ({ ...(await orig<object>()), browserPosition: () => Promise.reject(Object.assign(new Error("x"), { code: 1 })) }));

import Discover from "@/pages/customer/Discover";

const open = () => render(<MemoryRouter><Discover /></MemoryRouter>);

describe("Descobrir (novo)", () => {
  beforeEach(() => { m.show.mockResolvedValue({ menu: [], campaigns: [], challenges: [] }); m.stores.mockResolvedValue([
    store("bk", "Burguer King", "Hamburgueria", [rw("a", "Combo Cafe", 5), rw("b", "Combo Natal", 10)], 6),
    store("ba", "Barbearia do Zé", "Barbearia", [rw("c", "Corte grátis", 8)], null)
  ]); });

  it("logo do Stamply no topo e categorias fixas com ícone do sistema", async () => {
    open();
    expect(screen.getByRole("img", { name: "Stamply" })).toBeTruthy();
    const cats = await screen.findByRole("group", { name: "Categorias" });
    expect(within(cats).getByRole("button", { name: "Todas" })).toBeTruthy();
    expect(within(cats).getByRole("button", { name: "Lanches" })).toBeTruthy();
    expect(within(cats).getByRole("button", { name: "Barbearias" })).toBeTruthy();
    expect(within(cats).queryByRole("button", { name: "Hamburgueria" })).toBeNull();
  });

  it("Seus prêmios em linhas, só de lojas onde o cliente tem selos", async () => {
    open();
    const sec = await screen.findByRole("region", { name: "Seus prêmios" });
    const rows = within(sec).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    // ordem: pode resgatar primeiro; cada linha tem nome, loja, custo e situação
    for (const [i, parts] of [["Combo Cafe", "Burguer King", "5 selos", "Pode resgatar"], ["Combo Natal", "Burguer King", "10 selos", "Faltam 4 selos"]].entries()) {
      for (const t of parts) expect(rows[i].textContent).toContain(t);
    }
    expect(within(sec).queryByText("Corte grátis")).toBeNull();
  });

  it("lugares em blocos com as recompensas de cada um", async () => {
    open();
    const places = await screen.findByRole("region", { name: /Lugares/ });
    const bk = within(places).getByRole("article", { name: "Burguer King" });
    expect(within(bk).getAllByRole("listitem")).toHaveLength(2);
    const ba = within(places).getByRole("article", { name: "Barbearia do Zé" });
    expect(within(ba).getAllByRole("listitem")).toHaveLength(1);
    expect(within(ba).getByText("Barbearias")).toBeTruthy();
  });

  it("busca por nome de recompensa acha a loja", async () => {
    open();
    await screen.findByRole("region", { name: /Lugares/ });
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar loja, prêmio ou produto" }), "corte");
    const places = screen.getByRole("region", { name: /Lugares/ });
    expect(within(places).getByRole("article", { name: "Barbearia do Zé" })).toBeTruthy();
    expect(within(places).queryByRole("article", { name: "Burguer King" })).toBeNull();
  });

  it("rascunho da busca volta ao remontar a tela (ex.: o navegador recarregou a aba)", async () => {
    sessionStorage.clear();
    const first = open();
    await screen.findByRole("region", { name: /Lugares/ });
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar loja, prêmio ou produto" }), "corte");
    first.unmount();
    open();
    expect((await screen.findByRole("searchbox", { name: "Buscar loja, prêmio ou produto" }) as HTMLInputElement).value).toBe("corte");
    sessionStorage.clear();
  });

  it("filtro de categoria usa a categoria do sistema", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Barbearias" }));
    const places = screen.getByRole("region", { name: /Lugares/ });
    expect(within(places).queryByRole("article", { name: "Burguer King" })).toBeNull();
    expect(within(places).getByRole("article", { name: "Barbearia do Zé" })).toBeTruthy();
  });

  it("busca por item do cardápio acha a loja e mostra o preço", async () => {
    m.show.mockResolvedValue({ menu: [{ id: "x1", restaurant_id: "ba", name: "Pomada modeladora", description: null, price: 35, image_url: null }], campaigns: [], challenges: [] });
    open();
    await screen.findByRole("region", { name: /Lugares/ });
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar loja, prêmio ou produto" }), "pomada");
    const link = await screen.findByRole("link", { name: /Pomada modeladora.*35,00/ });
    expect(link.getAttribute("href")).toBe("/app/loja/ba?item=x1");
    expect(screen.queryByRole("article", { name: "Burguer King" })).toBeNull();
    sessionStorage.clear();
  });

  it("vitrine fora do ar não esconde as lojas", async () => {
    m.show.mockRejectedValue(new Error("sem rede"));
    open();
    expect(await screen.findByRole("article", { name: "Burguer King" })).toBeTruthy();
  });
});
