// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { plan, sameSecret } from "./automationRules.ts";

const item = (over) => ({ kind: "reactivation", customer_id: "c", restaurant_id: "r", title: "t", body: "b", url: "/app", opt_in: false, email: false, ...over });

test("push e e-mail só para quem aceitou marketing", () => {
  const p = plan([
    item({ customer_id: "a", opt_in: true, email: true }),
    item({ customer_id: "b", opt_in: true, email: false }),
    item({ customer_id: "c", opt_in: false, email: true }),
    item({ customer_id: "d", kind: "birthday", opt_in: false })
  ]);
  assert.deepEqual(p.push.map((i) => i.customer_id), ["a", "b"]);
  assert.deepEqual(p.email.map((i) => i.customer_id), ["a"]);
});

test("segredo do cron: igual passa, diferente, vazio ou ausente não", () => {
  assert.equal(sameSecret("abc123", "abc123"), true);
  assert.equal(sameSecret("abc124", "abc123"), false);
  assert.equal(sameSecret("abc", "abc123"), false);
  assert.equal(sameSecret("", "abc123"), false);
  assert.equal(sameSecret(null, "abc123"), false);
  assert.equal(sameSecret("abc123", undefined), false);
});
