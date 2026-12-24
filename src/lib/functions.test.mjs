import { test } from "node:test";
import assert from "node:assert/strict";
import { functionError } from "./functions.ts";

test("mostra a explicação que a função mandou no corpo", async () => {
  const context = new Response(JSON.stringify({ ok: false, message: "CPF ou CNPJ inválido." }), { status: 400 });
  const e = await functionError({ message: "Edge Function returned a non-2xx status code", context });
  assert.equal(e.message, "CPF ou CNPJ inválido.");
});

test("corpo que não é JSON ou falha de rede: fica a mensagem original", async () => {
  const context = new Response("<html>", { status: 502 });
  assert.match((await functionError({ message: "non-2xx", context })).message, /non-2xx/);
  assert.match((await functionError({ message: "Failed to send a request to the Edge Function", context: new TypeError("x") })).message, /Failed to send/);
});
