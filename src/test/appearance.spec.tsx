import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Appearance } from "@/components/Appearance";

describe("Perfil > Aparência", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  });

  it("três opções, com Seguir o celular marcado por padrão", () => {
    render(<Appearance />);
    expect(screen.getByRole("radio", { name: "Claro" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Escuro" })).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Seguir o celular" }) as HTMLInputElement).checked).toBe(true);
  });

  it("Escuro salva no navegador e aplica na hora; Claro desfaz", async () => {
    render(<Appearance />);
    await userEvent.click(screen.getByRole("radio", { name: "Escuro" }));
    expect(localStorage.getItem("stamply-theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: "Claro" }));
    expect(localStorage.getItem("stamply-theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
