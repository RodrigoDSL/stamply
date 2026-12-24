// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { scanKind } from "./scanKind.ts";

test("códigos que o banco conhece: cartão, QR antigo da carteira, resgate e código curto", () => {
  for (const t of [
    "0b6c1c2e111122223333444455556666",
    "https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf?cartao=ab12CD",
    "https://x.app/r/0b6c1c2e-1111-2222-3333-444455556666",
    " abc123 ", "ABCDEFG", "K7M 2P9Q", "K7M-2P9Q"
  ]) assert.deepEqual(scanKind(t), { kind: "code" }, t);
});

test("cartão antigo, sem código: pedir para atualizar", () => {
  assert.deepEqual(scanKind("https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf"), { kind: "old_card" });
});

test("qualquer outra coisa não é reconhecida", () => {
  for (const t of ["https://google.com", "https://x.app/scan?c=XYZ", "olá mundo", "", "AB12"]) assert.deepEqual(scanKind(t), { kind: "unknown" }, t);
});
