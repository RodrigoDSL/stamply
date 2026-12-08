// Rodar: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { signRs256, b64url } from "./googleJwt.ts";

async function keyPair() {
  const k = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", k.privateKey)).toString("base64");
  const pem = `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join("\n")}\n-----END PRIVATE KEY-----\n`;
  return { pem, pub: k.publicKey };
}
const dec = (s) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));

test("JWT RS256 assinado verifica com a chave pública e preserva acento", async () => {
  const { pem, pub } = await keyPair();
  const jwt = await signRs256({ nome: "Café ☕ São" }, pem);
  const [h, p, s] = jwt.split(".");
  assert.deepEqual(dec(h), { alg: "RS256", typ: "JWT" });
  assert.equal(dec(p).nome, "Café ☕ São");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pub, Buffer.from(s, "base64url"), new TextEncoder().encode(`${h}.${p}`));
  assert.equal(ok, true);
});

test("b64url sem padding nem + /", () => {
  assert.equal(b64url(new Uint8Array([251, 255, 254])), "-__-");
});
