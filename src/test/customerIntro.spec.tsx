import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CustomerIntro, INTRO_KEY } from "@/components/CustomerIntro";

describe("Boas-vindas do cliente", () => {
  it("mostra 3 passos uma única vez", () => {
    localStorage.removeItem(INTRO_KEY);
    const { unmount } = render(<CustomerIntro />);
    expect(screen.getByText("Escaneie no caixa")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
    fireEvent.click(screen.getByRole("button", { name: "Começar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    render(<CustomerIntro />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
