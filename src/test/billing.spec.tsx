import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), invoke: vi.fn(), toastError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: m.toastError } }));
vi.mock("@/lib/supabase", () => ({
  rpc: m.rpc,
  supabase: {
    from: m.from,
    functions: { invoke: m.invoke }
  }
}));

import Plan from "@/pages/restaurant/Plan";
import { BillingBanner } from "@/components/BillingBanner";

const SUB = { plan: "pro", plan_name: "Pro", price_cents: 14900, trial_ends_at: null, paid_until: null, has_subscription: false, is_owner: true };
const PLANS = [
  { id: "essencial", name: "Essencial", price_cents: 7900 },
  { id: "pro", name: "Pro", price_cents: 14900 }
];

beforeEach(() => {
  m.rpc.mockReset();
  m.from.mockReturnValue({ select: () => ({ order: () => Promise.resolve({ data: PLANS, error: null }) }) });
});

describe("Cobrança no painel", () => {
  it("bloqueado mostra a faixa de erro com o link para os planos", async () => {
    m.rpc.mockResolvedValue({ ...SUB, state: "blocked" });
    render(<MemoryRouter><BillingBanner /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Painel bloqueado"));
    expect(screen.getByRole("link", { name: "Ver planos" }).getAttribute("href")).toBe("/restaurant/plano");
  });

  it("em dia não mostra faixa", async () => {
    m.rpc.mockResolvedValue({ ...SUB, state: "active" });
    const { container } = render(<MemoryRouter><BillingBanner /></MemoryRouter>);
    await waitFor(() => expect(m.rpc).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  it("dono sem assinatura vê preços e botões de assinar", async () => {
    m.rpc.mockResolvedValue({ ...SUB, state: "trialing", trial_ends_at: new Date(Date.now() + 10 * 86400000).toISOString() });
    render(<MemoryRouter><Plan /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("button", { name: "Assinar Essencial" })).toBeTruthy());
    expect(screen.getByText("R$ 79,00")).toBeTruthy();
    expect(screen.getByText("R$ 149,00")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Assinar Pro" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("gerente vê o plano mas não assina", async () => {
    m.rpc.mockResolvedValue({ ...SUB, state: "active", is_owner: false });
    render(<MemoryRouter><Plan /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Só o dono da loja gerencia o plano.")).toBeTruthy());
    expect(screen.queryByRole("button", { name: /Assinar/ })).toBeNull();
    expect(screen.queryByLabelText(/CPF ou CNPJ/)).toBeNull();
  });

  const assinar = async () => {
    m.rpc.mockResolvedValue({ ...SUB, state: "trialing", trial_ends_at: new Date(Date.now() + 10 * 86400000).toISOString() });
    render(<MemoryRouter><Plan /></MemoryRouter>);
    fireEvent.change(await screen.findByLabelText(/CPF ou CNPJ/), { target: { value: "111" } });
    fireEvent.click(screen.getByRole("button", { name: "Assinar Pro" }));
  };

  it("recusa da cobrança aparece em português, com o motivo", async () => {
    m.invoke.mockResolvedValue({ data: null, error: { message: "Edge Function returned a non-2xx status code",
      context: new Response(JSON.stringify({ ok: false, message: "CPF ou CNPJ inválido." }), { status: 400 }) } });
    await assinar();
    await waitFor(() => expect(m.toastError).toHaveBeenCalledWith("CPF ou CNPJ inválido."));
  });

  it("depois de assinar, mostra o link da fatura na tela", async () => {
    m.invoke.mockResolvedValue({ data: { ok: true, invoice_url: "https://fatura.teste/1" }, error: null });
    await assinar();
    const link = await screen.findByRole("link", { name: /Abrir página de pagamento/ });
    expect(link.getAttribute("href")).toBe("https://fatura.teste/1");
  });
});
