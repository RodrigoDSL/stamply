import { test } from "node:test";
import assert from "node:assert/strict";
import { directionsUrl, storeShareUrl } from "./storeLinks.ts";

test("rota usa coordenadas quando existem", () => {
  assert.equal(directionsUrl({ name: "Café", address: "Rua A", latitude: -23.5, longitude: -46.6 }), "https://www.google.com/maps/dir/?api=1&destination=-23.5,-46.6");
});
test("sem coordenadas, usa nome e endereço", () => {
  assert.equal(directionsUrl({ name: "Café Bom", address: " Rua A, 10 " }), "https://www.google.com/maps/dir/?api=1&destination=Caf%C3%A9%20Bom%2C%20Rua%20A%2C%2010");
});
test("sem endereço nem coordenadas, não há rota", () => {
  assert.equal(directionsUrl({ name: "X", address: "  " }), null);
});
test("link para compartilhar a loja", () => {
  assert.equal(storeShareUrl("https://stamply.app/", "cafe bom"), "https://stamply.app/app/loja/cafe%20bom");
});
