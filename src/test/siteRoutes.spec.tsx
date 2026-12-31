import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

const m = vi.hoisted(() => ({ standalone: false }));
vi.mock("@/lib/push", () => ({ isStandalone: () => m.standalone }));
vi.mock("@/lib/supabase", () => ({ supabaseConfigured: true, rpc: vi.fn(), supabase: {} }));
vi.mock("@/auth/AuthProvider", () => ({ useAuth: () => ({ user: null, role: null, loading: false }) }));
vi.mock("@/pages/PartnerLanding", () => ({ default: () => <p>site da loja</p> }));
vi.mock("@/pages/Landing", () => ({ default: () => <p>site do cliente</p> }));
vi.mock("@/pages/auth/AuthPage", () => ({ default: () => null }));
vi.mock("@/pages/auth/ForgotPassword", () => ({ default: () => null }));
vi.mock("@/pages/auth/ResetPassword", () => ({ default: () => null }));
vi.mock("@/pages/RedeemInfo", () => ({ default: () => null }));
vi.mock("@/layouts/CustomerLayout", () => ({ CustomerLayout: () => null }));
vi.mock("@/layouts/RestaurantLayout", () => ({ RestaurantLayout: () => null }));
vi.mock("@/components/PinGate", () => ({ CounterWatch: () => null }));
import App from "@/App";

function Where() { const l = useLocation(); return <output>{l.pathname + l.search + l.hash}</output>; }
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /><Where /></MemoryRouter>);
const where = () => screen.getByRole("status").textContent;
beforeEach(() => { m.standalone = false; });

it("a inicial é o site da loja e /clientes é o do consumidor", async () => {
  const first = open("/");
  expect(await screen.findByText("site da loja")).toBeTruthy();
  first.unmount();
  open("/clientes");
  expect(await screen.findByText("site do cliente")).toBeTruthy();
});

it("o endereço antigo mantém a seção", async () => {
  open("/parceiros#planos");
  expect(await screen.findByText("site da loja")).toBeTruthy();
  expect(where()).toBe("/#planos");
});

it("o app instalado do cliente não abre no site de vendas", async () => {
  m.standalone = true;
  open("/");
  expect(await screen.findByText("site do cliente")).toBeTruthy();
});
