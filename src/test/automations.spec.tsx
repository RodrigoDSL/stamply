import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => {
  const eq = vi.fn(async () => ({ error: null }));
  const update = vi.fn((_values: Record<string, unknown>) => ({ eq }));
  // objeto fixo: o componente recarrega o formulário quando o restaurante muda
  const restaurant = { id: "r1", reactivation_enabled: false, reactivation_days: 30, reactivation_title: "Sentimos sua falta!", reactivation_message: "Volte!", reactivation_email: false, birthday_enabled: false, birthday_stamps: 1 };
  const auth = { refresh: vi.fn(), restaurant };
  return { update, eq, auth, toast: { error: vi.fn(), success: vi.fn() } };
});
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ update: m.update }) } }));
vi.mock("sonner", () => ({ toast: m.toast }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => m.auth }));

import { AutomationsSection } from "@/components/AutomationsSection";

describe("Automações do restaurante", () => {
  beforeEach(() => { m.update.mockClear(); m.eq.mockClear(); m.toast.error.mockClear(); });

  it("liga aniversário com 3 selos e salva só na própria loja", async () => {
    render(<AutomationsSection />);
    await userEvent.click(screen.getByLabelText("Dar selos no aniversário do cliente"));
    await userEvent.selectOptions(screen.getByLabelText("Selos de presente"), "3");
    await userEvent.click(screen.getByRole("button", { name: "Salvar automações" }));
    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0]).toMatchObject({ birthday_enabled: true, birthday_stamps: 3 });
    expect(m.eq).toHaveBeenCalledWith("id", "r1");
  });

  it("título vazio não é salvo e mostra o motivo", async () => {
    render(<AutomationsSection />);
    await userEvent.clear(screen.getByLabelText("Título"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar automações" }));
    expect(m.update).not.toHaveBeenCalled();
    expect(m.toast.error).toHaveBeenCalledWith(expect.stringMatching(/título/));
  });

  it("sem a coluna no banco, os lembretes não aparecem nem são enviados", async () => {
    render(<AutomationsSection />);
    expect(screen.queryByLabelText("Lembrar quem está perto de ganhar")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Salvar automações" }));
    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0]).not.toHaveProperty("reminders_enabled");
  });

  it("com a coluna, vêm desligados e o dono liga", async () => {
    const before = m.auth.restaurant;
    m.auth.restaurant = { ...before, reminders_enabled: false } as typeof before;
    render(<AutomationsSection />);
    const sw = screen.getByRole("switch", { name: "Lembrar quem está perto de ganhar" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(sw);
    await userEvent.click(screen.getByRole("button", { name: "Salvar automações" }));
    await waitFor(() => expect(m.update).toHaveBeenCalled());
    expect(m.update.mock.calls[0][0]).toMatchObject({ reminders_enabled: true });
    m.auth.restaurant = before;
  });
});
