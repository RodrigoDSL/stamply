import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ restaurant: { id: "r1", name: "Loja" }, role: "restaurant", signOut: vi.fn() }) }));
vi.mock("@/components/UnitSwitcher", () => ({ UnitSwitcher: () => null }));
vi.mock("@/components/BillingBanner", () => ({ BillingBanner: () => null }));
vi.mock("@/components/AreaLinks", () => ({ MyStampsLink: () => null }));
vi.mock("@/components/StoreNotices", () => ({ NoticesBell: () => null }));
vi.mock("@/components/QRScanner", () => ({ QRScanner: () => <div>leitor</div> }));

import { RestaurantLayout } from "@/layouts/RestaurantLayout";

function Validar() {
  const nav = useNavigate();
  return <div><div>tela validar</div><button onClick={() => nav(-1)}>voltar do celular</button></div>;
}

const app = (start = "/restaurant") =>
  render(
    <MemoryRouter initialEntries={[start]}>
      <Routes>
        <Route element={<RestaurantLayout />}>
          <Route path="/restaurant" element={<div>tela inicio</div>} />
          <Route path="/restaurant/validar" element={<Validar />} />
          <Route path="/restaurant/clientes" element={<div>tela clientes</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

// a camada do menu (fixed inset-0) cobre a tela: se ficar depois de fechar, bloqueia todos os toques
const overlayGone = () => waitFor(() => expect(document.querySelector(".fixed.inset-0.z-50")).toBeNull(), { timeout: 2000 });

describe("Menu ☰ do painel do restaurante", () => {
  it("depois de ir para Validar resgate pelo menu, a camada some e o ☰ abre de novo", async () => {
    const u = userEvent.setup();
    app();
    for (const label of ["Validar resgate", "Clientes", "Validar resgate", "Início"]) {
      await u.click(screen.getByLabelText("Abrir menu"));
      const link = await screen.findAllByRole("link", { name: label });
      await u.click(link[link.length - 1]); // o do menu do celular
      await overlayGone();
    }
    await u.click(screen.getByLabelText("Abrir menu"));
    expect(await screen.findByLabelText("Fechar menu")).toBeTruthy();
  }, 15_000); // abre o menu 5 vezes: passa de 5 s com a suíte inteira rodando

  it("o voltar do celular fecha o menu aberto", async () => {
    const u = userEvent.setup();
    app();
    await u.click(screen.getByLabelText("Abrir menu"));
    const link = await screen.findAllByRole("link", { name: "Validar resgate" });
    await u.click(link[link.length - 1]);
    await overlayGone();
    await u.click(screen.getByLabelText("Abrir menu"));
    await screen.findByLabelText("Fechar menu");
    screen.getByText("voltar do celular").click(); // a tela sob o menu, como o botão voltar do Android
    await overlayGone();
    expect(screen.getByText("tela inicio")).toBeTruthy();
  });
});
