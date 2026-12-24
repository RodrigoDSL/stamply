// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { prizesPerYear } from "./prizeMath.ts";

test("só conta cartela completa", () => {
  assert.deepEqual(prizesPerYear(6, 15), { visits: 72, prizes: 7, value: 105 });
  assert.deepEqual(prizesPerYear(0, 15), { visits: 0, prizes: 0, value: 0 });
});
