// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { unitError, extraUnitsText } from "./units.ts";

test("mensagens", () => {
  assert.equal(unitError("needs_pro"), "Unidades extras fazem parte do plano Pro. Veja em Plano.");
  assert.equal(unitError("too_many"), "Limite de 20 unidades.");
  assert.equal(unitError("?"), "Não foi possível criar a unidade.");
});

test("custo das unidades extras", () => {
  assert.equal(extraUnitsText(1), null);
  assert.equal(extraUnitsText(2), "1 unidade extra: + R$ 49,00/mês no plano Pro");
  assert.equal(extraUnitsText(4), "3 unidades extras: + R$ 147,00/mês no plano Pro");
});
