// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignHtml, chunk, emailRecipients, esc } from "./campaignRules.ts";

test("e-mail só para quem tem endereço e opt-in explícito", () => {
  const r = emailRecipients([
    { email: "a@x.com", marketing_opt_in: true },
    { email: "b@x.com", marketing_opt_in: false },
    { email: "c@x.com", marketing_opt_in: null },
    { email: null, marketing_opt_in: true },
    { email: "", marketing_opt_in: true }
  ]);
  assert.deepEqual(r.map((x) => x.email), ["a@x.com"]);
  assert.deepEqual(emailRecipients(null), []);
});

test("lotes de 100 sem perder nem repetir ninguém", () => {
  const items = Array.from({ length: 250 }, (_, i) => i);
  const groups = chunk(items, 100);
  assert.deepEqual(groups.map((g) => g.length), [100, 100, 50]);
  assert.deepEqual(groups.flat(), items);
  assert.deepEqual(chunk([], 100), []);
  assert.throws(() => chunk([1], 0));
});

test("texto do restaurante é escapado no HTML (sem injeção)", () => {
  assert.equal(esc(`<b>"Tom" & 'Jerry'</b>`), "&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;");
  const h = campaignHtml("<script>x</script>", "Oi <img src=x onerror=1>", "a & b", 'https://a.com/"><script>');
  assert.ok(!h.includes("<script>"));
  assert.ok(!h.includes("<img"));
  assert.ok(h.includes("a &amp; b"));
  assert.ok(h.includes('href="https://a.com/&quot;&gt;&lt;script&gt;"'));
});

test("e-mail traz o caminho para sair da lista", () => {
  assert.match(campaignHtml("Loja", "t", "m", "https://s.app"), /desative em Perfil/);
});

import { deliveryRows } from "./campaignRules.ts";

test("status por destinatário: lote aceito guarda o id do provedor na ordem", () => {
  const rows = deliveryRows("camp", [{ customer_id: "a" }, { customer_id: "b" }], true, { data: [{ id: "em_1" }, { id: "em_2" }] }, null);
  assert.deepEqual(rows.map((r) => [r.customer_id, r.status, r.provider_id]), [["a", "sent", "em_1"], ["b", "sent", "em_2"]]);
});

test("status por destinatário: lote recusado marca todos como falha com o motivo", () => {
  const rows = deliveryRows("camp", [{ customer_id: "a" }], false, { message: "bad" }, "HTTP 422");
  assert.deepEqual(rows[0], { campaign_id: "camp", customer_id: "a", channel: "email", status: "failed", provider_id: null, error: "HTTP 422" });
});

test("status por destinatário: resposta sem ids ainda conta como enviado", () => {
  assert.equal(deliveryRows("c", [{ customer_id: "a" }], true, null, null)[0].provider_id, null);
});
