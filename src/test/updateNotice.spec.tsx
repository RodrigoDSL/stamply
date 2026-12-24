import { act, fireEvent, render, screen } from "@testing-library/react";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UpdateNotice } from "@/components/UpdateNotice";

const update = vi.fn(() => Promise.resolve());
let sw: EventTarget;

const mount = (controller: object | null, reload = vi.fn()) => {
  sw = Object.assign(new EventTarget(), { controller, getRegistration: () => Promise.resolve({ update }) });
  Object.defineProperty(navigator, "serviceWorker", { value: sw, configurable: true });
  render(<><UpdateNotice reload={reload} /><Toaster /></>);
  return reload;
};
const swap = () => act(async () => { sw.dispatchEvent(new Event("controllerchange")); await new Promise((r) => setTimeout(r, 30)); });

describe("aviso de nova versão", () => {
  beforeEach(() => update.mockClear());
  afterEach(() => { delete (navigator as unknown as Record<string, unknown>).serviceWorker; });

  it("não avisa na primeira instalação, só na atualização seguinte", async () => {
    mount(null);
    await swap();
    expect(screen.queryByText("Nova versão disponível")).toBeNull();
    await swap();
    expect(screen.getByText("Nova versão disponível")).toBeTruthy();
  });

  it("só recarrega quando a pessoa toca em Atualizar", async () => {
    const reload = mount({});
    await swap();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("procura versão nova ao voltar para a aba", async () => {
    mount({});
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("navegador sem service worker não quebra", () => {
    render(<UpdateNotice />);
  });
});
