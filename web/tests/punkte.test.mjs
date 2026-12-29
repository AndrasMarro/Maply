import assert from "node:assert/strict";
import { test } from "node:test";
import { abZoom, ALLE_AB } from "../src/punkte.ts";

test("Wichtige Orte bekommen ihre Nadel zuerst", () => {
  const orte = [
    { lon: 7.4442, lat: 46.9465, rang: 1 },
    { lon: 7.4445, lat: 46.9467, rang: 9 },
    { lon: 9.52, lat: 47.14, rang: 0 },
    { lon: 7.4445, lat: 46.9467, rang: 0 },
  ];
  const [klein, gross, weitWeg, gleich] = abZoom(orte, (o) => o.rang);
  assert.equal(gross, 5, "der wichtigste ist immer da");
  assert.ok(weitWeg < 9, "wer allein steht, erscheint früh");
  assert.ok(klein > 12, "der Nachbar wartet, bis Platz ist");
  assert.equal(gleich, ALLE_AB, "am selben Fleck erst ganz nah");
  assert.equal(abZoom([], () => 0).length, 0);
});

test("40'000 Orte sind schnell verteilt", () => {
  const orte = Array.from({ length: 40_000 }, (_, i) => ({ lon: 6 + ((i * 7919) % 11000) / 1000, lat: 46 + ((i * 104729) % 3000) / 1000 }));
  const start = performance.now();
  abZoom(orte, () => 0);
  assert.ok(performance.now() - start < 1500);
});
