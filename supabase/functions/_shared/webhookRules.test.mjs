// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStatus, parseEvent, svixSign, verifySvix, withoutSuppressed } from "./webhookRules.ts";

const SECRET = "whsec_" + Buffer.from("segredo-de-teste-123").toString("base64");
const NOW = 1_800_000_000;
const BODY = JSON.stringify({ type: "email.delivered", data: { email_id: "em_1", to: ["Ana@Teste.com"] } });

async function headers(body = BODY, ts = NOW, secret = SECRET) {
  return { id: "msg_1", timestamp: String(ts), signature: `v1,${await svixSign(secret, "msg_1", String(ts), body)}` };
}

test("assinatura válida passa", async () => {
  assert.equal(await verifySvix(SECRET, await headers(), BODY, NOW), true);
});

test("aceita quando uma das várias assinaturas confere", async () => {
  const h = await headers();
  h.signature = `v1,AAAA ${h.signature}`;
  assert.equal(await verifySvix(SECRET, h, BODY, NOW), true);
});

test("corpo alterado, outro segredo ou sem cabeçalho é recusado", async () => {
  assert.equal(await verifySvix(SECRET, await headers(), BODY.replace("em_1", "em_2"), NOW), false);
  const other = "whsec_" + Buffer.from("outro").toString("base64");
  assert.equal(await verifySvix(SECRET, await headers(BODY, NOW, other), BODY, NOW), false);
  assert.equal(await verifySvix(SECRET, { id: null, timestamp: String(NOW), signature: "v1,x" }, BODY, NOW), false);
  assert.equal(await verifySvix("", await headers(), BODY, NOW), false);
});

test("horário com mais de 5 minutos de diferença é recusado", async () => {
  assert.equal(await verifySvix(SECRET, await headers(BODY, NOW - 301), BODY, NOW), false);
  assert.equal(await verifySvix(SECRET, await headers(BODY, NOW + 301), BODY, NOW), false);
  assert.equal(await verifySvix(SECRET, await headers(BODY, NOW - 299), BODY, NOW), true);
});

test("evento: tradução e e-mail em minúsculas", () => {
  assert.deepEqual(parseEvent(JSON.parse(BODY)), { event: "delivered", providerId: "em_1", email: "ana@teste.com", permanent: true, at: null });
  assert.equal(parseEvent({ type: "email.clicked", data: { email_id: "x" } }), null);
  assert.equal(parseEvent({ type: "email.opened", data: {} }), null);
  assert.equal(parseEvent(null), null);
});

test("evento: devolução temporária não é permanente", () => {
  assert.equal(parseEvent({ type: "email.bounced", data: { email_id: "x", to: ["a@b.c"], bounce: { type: "Transient" } } }).permanent, false);
  assert.equal(parseEvent({ type: "email.bounced", data: { email_id: "x", to: ["a@b.c"], bounce: { type: "Permanent" } } }).permanent, true);
});

test("status só avança; devolvido e spam são finais", () => {
  assert.equal(nextStatus("sent", "delivered"), "delivered");
  assert.equal(nextStatus("delivered", "opened"), "opened");
  assert.equal(nextStatus("opened", "delivered"), "opened");
  assert.equal(nextStatus("sent", "bounced"), "bounced");
  assert.equal(nextStatus("bounced", "opened"), "bounced");
  assert.equal(nextStatus("complained", "delivered"), "complained");
});

test("supressão tira o e-mail da lista sem olhar maiúsculas", () => {
  const list = [{ email: "a@x.com" }, { email: "B@x.com" }, { email: null }];
  assert.deepEqual(withoutSuppressed(list, ["b@x.com"]), [{ email: "a@x.com" }, { email: null }]);
});
