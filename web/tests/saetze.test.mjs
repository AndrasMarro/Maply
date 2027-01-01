import assert from "node:assert/strict";
import { test } from "node:test";
import { saetze, satzBei } from "../src/saetze.ts";

test("Untertitel trennen nach Sätzen, nicht nach Daten", () => {
  const text = "Am 4. September reisst eine Mine ein Loch. Der Sturm scheitert. 200 Mann fallen.";
  assert.deepEqual(saetze(text), ["Am 4. September reisst eine Mine ein Loch.", "Der Sturm scheitert.", "200 Mann fallen."]);
  assert.deepEqual(saetze("Die St. Galler kehren um. Bei St. Jakob wird es still."), ["Die St. Galler kehren um.", "Bei St. Jakob wird es still."]);
  assert.equal(satzBei(text, 0), "Am 4. September reisst eine Mine ein Loch.");
  assert.equal(satzBei(text, 0.6), "Der Sturm scheitert.");
  assert.equal(satzBei(text, 1), "200 Mann fallen.");
});
