import assert from "node:assert/strict";
import { test } from "node:test";
import { liesTour, packe } from "../src/teilen.ts";

const w = {
  id: "eigen-1", name: "Über den Grat – «schön»", route: "Aufgenommen am 1. Januar", von: "Göschenen", nach: "Andermatt",
  meter: 4900, auf: 422, ab: 90, minuten: 110, tief: 1100, hoch: 1440, schwer: 2, amtlich: true, markiert: 0.9,
  kantone: ["UR"], profil: [1100, 1300, 1440], linie: "abc", web: "javascript:alert(1)",
};
const punkte = [{ lon: 8.58, lat: 46.66, name: "Göschenen" }, { lon: 8.59, lat: 46.63 }];
const weg = () => [[8.58, 46.66], [8.59, 46.63]];

test("Eine geteilte Tour kommt an, wie sie war", async () => {
  const link = await packe({ w, punkte });
  assert.match(link, /^[\w-]+$/, "passt ohne Umwandeln in einen Link");
  const t = await liesTour(link, weg, "eigen-neu");
  const { web, ...rest } = w;
  assert.deepEqual(t.w, { ...rest, id: "eigen-neu", route: "Mit dir geteilt" });
  assert.deepEqual(t.punkte.map((p) => p.name), ["Göschenen", undefined]);
});

test("Kaputte und fremde Links öffnen nichts", async () => {
  const lies = (link, linie = weg) => liesTour(link, linie, "x");
  const gut = await packe({ w, punkte });
  const warn = console.warn;
  console.warn = () => {};
  for (const falsch of [{ meter: "4900" }, { profil: [] }, { hoch: 1e9 }, { kantone: "UR" }, { von: { toString: 1 } }, { schwer: 2.5 }, { name: "x".repeat(300) }])
    assert.equal(await lies(await packe({ w: { ...w, ...falsch }, punkte })), undefined, JSON.stringify(falsch).slice(0, 60));
  assert.equal(await lies(await packe({ w, punkte: [{ lon: 200, lat: 0 }, punkte[0]] })), undefined);
  assert.equal(await lies(gut, () => [[0, 0], [8, 46]]), undefined, "Linie ausserhalb der Alpen");
  for (const link of ["", "%%%", gut.slice(0, 40), "A".repeat(30_000)]) assert.equal(await lies(link), undefined);
  console.warn = warn;
});
