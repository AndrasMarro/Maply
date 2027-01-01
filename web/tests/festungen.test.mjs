import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FESTUNGEN, festungAn, naechsterTag, tagName, WIE } from "../src/festungen.ts";

test("Der nächste offene Tag stimmt mit den Angaben der Betreiber", () => {
  const ab = (id, tag) => naechsterTag(festungAn(id), tag);
  // Vitznau: im Winter der erste Samstag, ab Mai jeder Freitag
  assert.equal(ab("n775725008", "2027-01-01"), "2027-01-02");
  assert.equal(ab("n775725008", "2027-01-03"), "2027-02-06");
  assert.equal(ab("n775725008", "2027-05-02"), "2027-05-07");
  // Beatenberg: im Mai der erste und dritte Freitag
  assert.equal(ab("n12265642680", "2027-05-08"), "2027-05-21");
  // Heldsberg: einzelne Tage im Winter, danach jeden Samstag
  assert.equal(ab("w81759684", "2027-01-01"), "2027-01-16");
  assert.equal(ab("w81759684", "2027-03-14"), "2027-03-27");
  // Crestawald: im Hochsommer auch am Montag
  assert.equal(ab("r19114094", "2027-07-05"), "2027-07-05");
  // Ohne feste Tage und nach dem letzten bekannten Datum gibt es keinen.
  assert.equal(ab("w225673160", "2027-01-01"), undefined);
  assert.equal(ab("w697105843", "2027-11-01"), undefined);
});

test("Tage heissen heute, morgen oder mit Namen", () => {
  assert.equal(tagName("2027-01-01", "2027-01-01"), "heute");
  assert.equal(tagName("2027-01-02", "2027-01-01"), "morgen");
  assert.match(tagName("2027-02-06", "2027-01-01"), /^Samstag, 6\. Februar$/);
  assert.match(tagName("2028-01-01", "2027-06-01"), /2028$/);
});

test("Jede Festung gibt es auf der Karte, und jede Regel ergibt einen Tag", () => {
  const ids = new Set(
    ["orte", "militaer", "at/orte", "at/militaer"].flatMap((d) =>
      JSON.parse(readFileSync(new URL(`../public/daten/${d}.json`, import.meta.url), "utf8")).orte.map((o) => o.id),
    ),
  );
  for (const f of FESTUNGEN) {
    assert.ok(ids.has(f.id), `${f.name}: ${f.id}`);
    assert.ok(WIE[f.wie] && f.wann && /^https?:/.test(f.web), f.name);
    if (f.regeln) assert.ok(naechsterTag(f, "2027-01-01"), f.name);
  }
  assert.equal(new Set(FESTUNGEN.map((f) => f.id)).size, FESTUNGEN.length);
});
