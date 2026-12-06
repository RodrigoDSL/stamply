// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readReferral, referralLink } from "./referral.ts";

test("link de indicação", () => {
  assert.equal(referralLink("https://stamply.app/", "AB23CD45", "pao-amigo"), "https://stamply.app/cadastro?ref=AB23CD45&loja=pao-amigo");
});

test("lê ?ref e ?loja válidos e normaliza", () => {
  assert.deepEqual(readReferral("?ref=ab23cd45&loja=Pao-Amigo"), { ref: "AB23CD45", loja: "pao-amigo" });
  assert.equal(readReferral("?ref=AB23CD45"), null);
  assert.equal(readReferral("?loja=pao"), null);
  assert.equal(readReferral("?ref=<script>&loja=pao"), null);
  assert.equal(readReferral("?ref=AB23CD45&loja=../x"), null);
  assert.equal(readReferral(""), null);
});
