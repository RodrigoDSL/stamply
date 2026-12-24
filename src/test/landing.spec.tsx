import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ stores: [] as unknown[] }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (t: string) => {
      const res = Promise.resolve({ data: t === "restaurants" ? m.stores : [{ id: "pro", name: "Pro", price_cents: 14900 }] });
      const q: Record<string, unknown> = { then: res.then.bind(res) };
      for (const k of ["select", "eq", "order", "limit"]) q[k] = () => q;
      return q;
    }
  }
}));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: null, role: null, loading: false }) }));
import Landing from "@/pages/Landing";
import PartnerLanding from "@/pages/PartnerLanding";

const store = (n: number, category: string) => ({ id: `${n}`, name: `Loja ${n}`, slug: `l${n}`, category, city: "Fortaleza", brand_color: "#123456", cover_url: null });
const show = () => render(<MemoryRouter><Landing /></MemoryRouter>);
beforeEach(() => { m.stores = []; });

it("a cartela carimba, completa e troca pelo prêmio", async () => {
  show();
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Ganhar um selo" }));
  expect(screen.getByText("Cartela completa! Você ganhou um café grátis.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Trocar pelo prêmio" }));
  expect(screen.getByText(/Prêmio entregue/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Pizza" }));
  expect(screen.getByText("Faltam 3 selos para uma pizza broto")).toBeTruthy();
  await screen.findByText("As primeiras lojas estão entrando agora");
});

it("a conta muda com as visitas", async () => {
  show();
  fireEvent.change(screen.getByLabelText("Visitas por mês nas suas lojas"), { target: { value: "10" } });
  expect(screen.getByText("120")).toBeTruthy();
  await screen.findByText("As primeiras lojas estão entrando agora");
});

it("poucas lojas: convite no lugar da vitrine; com 3, mostra e filtra", async () => {
  m.stores = [store(1, "Pizza"), store(2, "Cafés")];
  const first = show();
  await screen.findByText("As primeiras lojas estão entrando agora");
  expect(screen.queryByText("Loja 1")).toBeNull();
  first.unmount();
  m.stores = [store(1, "Pizza"), store(2, "Cafés"), store(3, "Pizza")];
  show();
  await screen.findByText("Loja 2");
  fireEvent.click(screen.getByRole("button", { name: "Cafés" }));
  await waitFor(() => expect(screen.queryByText("Loja 1")).toBeNull());
});

it("o site do cliente não mostra nada da loja, só o link do rodapé", async () => {
  const { container } = show();
  await screen.findByText("As primeiras lojas estão entrando agora");
  expect(container.textContent).not.toMatch(/teste grátis|14 dias|planos|painel|Modo Caixa|NPS|webhook|restaurante\b/i);
  expect(container.querySelectorAll('a[href^="/restaurant"]')).toHaveLength(0);
  const toPartner = container.querySelectorAll('a[href^="/parceiros"]');
  expect(toPartner).toHaveLength(1);
  expect(toPartner[0].closest("footer")).toBeTruthy();
});

it("o site do parceiro tem planos, dúvidas da loja e leva ao cadastro da loja", async () => {
  const { container } = render(<MemoryRouter><PartnerLanding /></MemoryRouter>);
  expect(await screen.findByText(/149,00/)).toBeTruthy();
  expect(screen.getByText("Como funciona o teste grátis?")).toBeTruthy();
  expect(screen.queryByText("Preciso baixar um aplicativo?")).toBeNull();
  expect(screen.getByRole("link", { name: "Testar 14 dias grátis" }).getAttribute("href")).toBe("/restaurant/cadastro");
  expect(container.querySelectorAll('a[href="/cadastro"], a[href="/login"]')).toHaveLength(0);
});
