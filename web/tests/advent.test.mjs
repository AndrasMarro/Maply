import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { imAdvent, marktzeit } from "../src/advent.ts";

test("Märkte gibt es nur im Advent und bis Dreikönig", () => {
  assert.equal(imAdvent(new Date(2026, 11, 23)), true);
  assert.equal(imAdvent(new Date(2027, 0, 6)), true);
  assert.equal(imAdvent(new Date(2027, 0, 20)), false);
  assert.equal(imAdvent(new Date(2027, 6, 1)), false);
});

test("Ein Markt ist offen, am letzten Tag, vorbei oder vom Vorjahr", () => {
  const dauer = "2026-11-13/2026-12-23";
  const am = (j, m, t) => marktzeit(dauer, new Date(j, m - 1, t));
  assert.match(am(2026, 11, 1).text, /^Ab 13\. November/);
  assert.match(am(2026, 12, 1).text, /^Offen bis 23\. Dezember/);
  assert.match(am(2026, 12, 23).text, /letzte Tag/);
  assert.deepEqual([am(2026, 12, 24).vorbei, am(2027, 1, 5).vorbei], [true, true]);
  assert.match(am(2027, 12, 1).text, /^2026 war/);
  assert.equal(marktzeit("2026-11-06/2027-01-06", new Date(2027, 0, 2)).text, "Offen bis 6. Januar.");
  assert.equal(marktzeit(undefined).vorbei, false);
});

test("Die Marktlisten sind vollständig und ohne Doppel", () => {
  for (const datei of ["advent", "at/advent"]) {
    const { orte } = JSON.parse(readFileSync(new URL(`../public/daten/${datei}.json`, import.meta.url), "utf8"));
    assert.equal(new Set(orte.map((o) => o.id)).size, orte.length);
    for (const o of orte) {
      assert.ok(o.art === "advent" && o.name && o.kanton && o.lon && o.lat, o.id);
      if (o.dauer) {
        const [von, bis] = o.dauer.split("/");
        assert.ok(!Number.isNaN(Date.parse(von)) && von < bis, o.id);
      }
      if (o.web) assert.match(o.web, /^https:/);
    }
  }
});
