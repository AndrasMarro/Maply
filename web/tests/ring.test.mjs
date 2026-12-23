import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aufWelt, imRing, lage, vereint } from "../src/ring.ts";

const lies = (name) => JSON.parse(readFileSync(new URL(`../src/${name}.json`, import.meta.url), "utf8"));
const [ch, at] = [lies("schweiz"), lies("oesterreich")];

test("Orte liegen im richtigen Land", () => {
  for (const [name, lon, lat, land] of [
    ["Bern", 7.44, 46.95, "ch"], ["Genf", 6.14, 46.2, "ch"], ["Chur", 9.53, 46.85, "ch"],
    ["Wien", 16.37, 48.21, "at"], ["Bregenz", 9.74, 47.5, "at"], ["Lienz", 12.77, 46.83, "at"],
    ["Vaduz", 9.52, 47.14, undefined], ["München", 11.58, 48.14, undefined],
  ]) {
    assert.equal(imRing(ch, lon, lat), land === "ch", `${name} in der Schweiz`);
    assert.equal(imRing(at, lon, lat), land === "at", `${name} in Österreich`);
  }
});

test("Kacheln innen, aussen und auf der Grenze", () => {
  const welt = at.map(aufWelt);
  assert.equal(lage(welt, 14, 8936, 5681), "innen"); // Wien
  assert.equal(lage(welt, 10, 530, 362), "aussen"); // Zentralschweiz
  assert.equal(lage(welt, 8, 135, 89), "rand"); // Vorarlberg
  assert.equal(lage(welt, 4, 8, 5), "rand"); // ganz Mitteleuropa
});

test("Beide Länder als eine Fläche mit Liechtenstein als Insel", () => {
  const { aussen, insel } = vereint(ch, at);
  for (const [lon, lat] of [[7.44, 46.95], [6.14, 46.2], [9.53, 46.85], [16.37, 48.21], [9.74, 47.5], [10.2, 47.1], [9.52, 47.14]]) {
    assert.ok(imRing(aussen, lon, lat), `${lon}, ${lat} liegt innen`);
  }
  for (const [lon, lat] of [[11.58, 48.14], [9.19, 45.46], [11.35, 46.5], [9.6, 47.7]]) assert.ok(!imRing(aussen, lon, lat), `${lon}, ${lat} liegt aussen`);
  assert.ok(imRing(insel, 9.52, 47.14) && !imRing(insel, 9.6, 47.4) && !imRing(insel, 9.4, 47.1));
  assert.ok(insel.length > 50 && aussen.length > 4500, `${insel.length} und ${aussen.length} Punkte`);
});
