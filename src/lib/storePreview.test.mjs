import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { previewBalance } from "./storePreview.ts";

test("clientes de exemplo seguem o prêmio mais barato", () => {
  const rw = [{ stamps_cost: 10 }, { stamps_cost: 5 }];
  assert.equal(previewBalance("new", rw), 0);
  assert.equal(previewBalance("almost", rw), 4);
  assert.equal(previewBalance("ready", rw), 5);
  assert.equal(previewBalance("almost", [{ stamps_cost: 1 }]), 0);
  assert.equal(previewBalance("ready", []), 0);
});

test("app da loja abre no painel, separado do app do cliente", () => {
  const m = JSON.parse(readFileSync(new URL("../../public/parceiros.webmanifest", import.meta.url), "utf8"));
  assert.equal(m.start_url, "/restaurant");
  assert.equal(m.id, "/restaurant");
  for (const s of m.shortcuts) assert.ok(s.url.startsWith(m.scope));
});
