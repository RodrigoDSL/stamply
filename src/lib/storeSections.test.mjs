// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { challengesMissing, promosMissing, sectionOrder } from "./storeSections.ts";

test("mais perto do prêmio primeiro", () => {
  assert.deepEqual(sectionOrder({ card: 5, promos: 1, challenges: 2 }), ["promos", "challenges", "card"]);
  assert.deepEqual(sectionOrder({ card: 0, promos: 0, challenges: 0 }), ["card", "promos", "challenges"]);
  assert.deepEqual(sectionOrder({ card: 3, promos: null, challenges: undefined }), ["card", "promos", "challenges"]);
  assert.deepEqual(sectionOrder({ card: 4, challenges: 1 }), ["challenges", "card", "promos"]);
});
test("desafios", () => {
  assert.equal(challengesMissing([{ visits_needed: 3, progress: 1, completed: false }, { visits_needed: 5, progress: 5, completed: true }]), 2);
  assert.equal(challengesMissing([{ visits_needed: 3, progress: 3, completed: true }]), null);
  assert.equal(challengesMissing([]), null);
});
test("promoções", () => {
  assert.equal(promosMissing([{ goal: 10, balance: 7 }, { goal: 5, balance: 1 }], 0), 3);
  assert.equal(promosMissing([{ goal: 10, balance: 7 }], 1), 0);
  assert.equal(promosMissing([], 0), null);
});
