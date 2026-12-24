// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isGain, movementLabel, movementText } from "./movement.ts";

test("cada tipo de movimento tem texto próprio, com singular e plural", () => {
  const t = (kind, delta) => movementText({ kind, delta });
  assert.equal(t("earn", 1), "ganhou 1 selo");
  assert.equal(t("earn", 3), "ganhou 3 selos");
  assert.equal(t("birthday", 2), "ganhou 2 selos de aniversário");
  assert.equal(t("referral", 1), "ganhou 1 selo por indicação");
  assert.equal(t("tier", 1), "ganhou 1 selo de bônus do nível");
  assert.equal(t("challenge", 5), "ganhou 5 selos por completar um desafio");
  assert.equal(t("adjust", -4), "teve 4 selos vencidos");
  assert.equal(t("adjust", 2), "recebeu um ajuste de 2 selos");
  assert.equal(t("redeem", -5), "usou 5 selos em um resgate");
});

test("vencimento não é selo ganho nem resgate", () => {
  assert.equal(movementLabel({ kind: "adjust", delta: -4 }), "Selos vencidos");
  assert.equal(movementLabel({ kind: "tier", delta: 1 }), "Bônus do nível");
  assert.equal(isGain({ kind: "adjust", delta: -4 }), false);
  assert.equal(isGain({ kind: "redeem", delta: -4 }), false);
  assert.equal(isGain({ kind: "challenge", delta: 5 }), true);
});
