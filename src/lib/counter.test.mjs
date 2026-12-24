import test from "node:test";
import assert from "node:assert/strict";

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();
const c = await import("./counter.ts");
const soon = () => new Date(Date.now() + 60_000).toISOString();
const DB = "https://x.supabase.co/rest/v1/rpc/create_sale_qr";

test("identificação vai só nas chamadas ao banco", () => {
  assert.equal(c.withCounterToken(DB, { method: "POST" }).headers, undefined);
  c.setCounterSession({ id: "1", name: "Ana", token: "abc", expires_at: soon(), store: "r1" });
  const i = c.withCounterToken(DB, { method: "POST", headers: { apikey: "k" } });
  assert.equal(i.headers.get("x-counter-token"), "abc");
  assert.equal(i.headers.get("apikey"), "k");
  assert.equal(i.method, "POST");
  assert.equal(c.withCounterToken("https://x.supabase.co/functions/v1/a", undefined), undefined);
  assert.equal(c.withCounterToken("https://x.supabase.co/auth/v1/token", undefined), undefined);
});

test("identificação vencida ou estragada não vale", () => {
  assert.equal(c.counterSession(JSON.stringify({ token: "a", expires_at: new Date(0).toISOString() })), null);
  assert.equal(c.counterSession("{"), null);
});

test("ligar ou desligar o PIN no aparelho tira quem estava dentro", () => {
  c.setCounterSession({ id: "1", name: "Ana", token: "abc", expires_at: soon(), store: "r1" });
  c.setPinStore("r1");
  assert.equal(c.pinStore(), "r1");
  assert.equal(c.counterSession(), null);
  c.setPinStore(null);
  assert.equal(c.pinStore(), null);
});

test("atividade soma os dias por pessoa", () => {
  const r = (key, day, stamps, rewards = 0, alerts = 0) => ({ key, name: key, day, stamps, sales: 1, rewards, alerts });
  const p = c.byPerson([r("a", "2026-12-24", 2), r("b", "2026-12-24", 9, 1, 1), r("a", "2026-12-23", 3, 2)]);
  assert.deepEqual(p.map((x) => [x.key, x.stamps, x.rewards, x.alerts, x.days.length]), [["b", 9, 1, 1, 1], ["a", 5, 2, 0, 2]]);
});
