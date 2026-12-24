import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Help from "@/pages/Help";
import { OfflineBanner } from "@/components/OfflineBanner";
import { supportWhatsApp } from "@/lib/config";

describe("Central de ajuda", () => {
  it("a do parceiro busca e mostra a resposta", () => {
    render(<MemoryRouter><Help audience="partner" /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Buscar na ajuda"), { target: { value: "funcionários" } });
    const q = screen.getByRole("button", { name: "Como coloco funcionários?" });
    fireEvent.click(q);
    expect(screen.getByText(/Configurações → Equipe/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Buscar na ajuda"), { target: { value: "xyzxyz" } });
    expect(screen.getByText(/Nada encontrado/)).toBeTruthy();
  });

  it("a do cliente não mostra dúvidas da loja", () => {
    render(<MemoryRouter><Help audience="customer" /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Como ganho selos?" })).toBeTruthy();
    expect(screen.queryByText("Como coloco funcionários?")).toBeNull();
  });

  it("WhatsApp do suporte só com número válido", () => {
    expect(supportWhatsApp("oi", "")).toBeNull();
    expect(supportWhatsApp("oi", "(11) 9999")).toBeNull();
    expect(supportWhatsApp("olá", "+55 (11) 99999-0000")).toBe("https://wa.me/5511999990000?text=ol%C3%A1");
  });
});

describe("Aviso sem internet", () => {
  it("aparece ao perder a conexão e some quando volta", () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => { dispatchEvent(new Event("offline")); });
    expect(screen.getByRole("alert").textContent).toContain("Sem internet");
    act(() => { dispatchEvent(new Event("online")); });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
