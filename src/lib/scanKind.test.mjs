// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { scanKind } from "./scanKind.ts";

test("QR do cartão da carteira", () => {
  assert.deepEqual(scanKind("https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf?cartao=ab12CD"), { kind: "card", code: "ab12CD" });
});

test("cartão antigo, sem código: pedir para atualizar", () => {
  assert.deepEqual(scanKind("https://stamply-zeta.vercel.app/app/loja/burguer-king-8yxf"), { kind: "old_card" });
});

test("código de resgate: link /r/, 6 letras ou vale de 7", () => {
  assert.deepEqual(scanKind("https://x.app/r/0b6c1c2e-1111-2222-3333-444455556666"), { kind: "redeem", code: "https://x.app/r/0b6c1c2e-1111-2222-3333-444455556666" });
  assert.deepEqual(scanKind(" abc123 "), { kind: "redeem", code: "ABC123" });
  assert.deepEqual(scanKind("ABCDEFG"), { kind: "redeem", code: "ABCDEFG" });
});

test("qualquer outra coisa não é reconhecida", () => {
  for (const t of ["https://google.com", "https://x.app/scan?c=XYZ", "olá mundo", ""]) assert.deepEqual(scanKind(t), { kind: "unknown" }, t);
});
