import assert from "node:assert/strict";
import { test } from "node:test";
import { abschnitt, stelleAuf, wegBis } from "../src/linie.ts";

// Dem Äquator entlang, damit ein Grad überall gleich lang ist
const linie = [[0, 0], [1, 0], [1, 0], [3, 0], [4, 0]];
const rund = (punkte) => punkte.map(([a, b]) => [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6]);

test("Stellen und Teilwege einer Linie", () => {
  assert.deepEqual(rund([stelleAuf(linie, 0), stelleAuf(linie, 0.5), stelleAuf(linie, 1)]), [[0, 0], [2, 0], [4, 0]]);
  assert.deepEqual(stelleAuf([[7, 46]], 0.3), [7, 46], "ein einzelner Punkt bleibt stehen");
  assert.deepEqual(rund(wegBis(linie, 0)), [[0, 0]]);
  assert.deepEqual(wegBis([[7, 46]], 0.5), [[7, 46]], "wer steht, bekommt keinen zweiten Punkt");
  assert.deepEqual(rund(wegBis(linie, 0.5)), [[0, 0], [1, 0], [1, 0], [2, 0]]);
  assert.deepEqual(rund(wegBis(linie, 1)), rund(linie));
  assert.deepEqual(rund(abschnitt(linie, 0.5, 1)), [[2, 0], [3, 0], [4, 0]]);
  assert.deepEqual(rund(abschnitt(linie, 1, 0.5)), [[4, 0], [3, 0], [2, 0]], "rückwärts");
  assert.deepEqual(rund(abschnitt(linie, 0.5, 0.5)), [[2, 0]], "wer steht, hat keinen Weg");
});
