import { afterEach, expect, it, vi } from "vitest";
import { rpc } from "@/lib/supabase";
import { rawSession, setCounterSession } from "@/lib/counter";

afterEach(() => { vi.unstubAllGlobals(); setCounterSession(null); });
const reply = (message: string) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ message, code: "P0001" }), { status: 400, headers: { "content-type": "application/json" } }));
const enter = () => setCounterSession({ id: "p1", name: "Bruna", token: "t", expires_at: new Date(Date.now() + 60_000).toISOString(), store: "r1" });

it("PIN que deixou de valer tira a pessoa do caixa", async () => {
  enter();
  reply("counter_session_ended");
  await expect(rpc("create_sale_qr")).rejects.toBeTruthy();
  expect(rawSession()).toBeNull();
});

it("outro erro mantém a pessoa no caixa", async () => {
  enter();
  reply("outro erro");
  await expect(rpc("create_sale_qr")).rejects.toBeTruthy();
  expect(rawSession()).not.toBeNull();
});
