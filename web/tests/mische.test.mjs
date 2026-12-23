// Aufruf: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { markenFuerNeues, mische } from "../src/mische.ts";

const um = (ms) => new Date(ms).toISOString();

test("die spätere Änderung gewinnt", () => {
  const hier = { a: "hier", b: "hier", c: "hier" };
  const { werte, marken } = mische(hier, { a: 2000, b: 1000 }, [
    { id: "a", wert: "konto", geaendert: um(1000) },
    { id: "b", wert: "konto", geaendert: um(2000) },
    { id: "c", wert: "konto", geaendert: um(1) },
    { id: "d", wert: "konto", geaendert: um(1) },
  ]);
  assert.deepEqual(werte, { a: "hier", b: "konto", c: "konto", d: "konto" });
  assert.deepEqual(marken, { a: 2000 }, "nur «a» muss noch ins Konto");
  assert.deepEqual(hier, { a: "hier", b: "hier", c: "hier" }, "die Vorlage bleibt unverändert");
});

test("Gelöschtes bleibt gelöscht, bis es später wieder kommt", () => {
  assert.deepEqual(mische({ a: 1 }, {}, [{ id: "a", wert: null, geaendert: um(5) }]).werte, {});
  assert.deepEqual(mische({}, { a: 9 }, [{ id: "a", wert: 1, geaendert: um(5) }]), { werte: {}, marken: { a: 9 } });
  assert.deepEqual(mische({}, { a: 3 }, [{ id: "a", wert: 1, geaendert: um(5) }]), { werte: { a: 1 }, marken: {} });
});

test("ein neues Konto bekommt alles vom Gerät, aber keine Löschungen", () => {
  assert.deepEqual(markenFuerNeues({ alt: 1, neu: 1 }, { neu: 7, weg: 8 }), { alt: 0, neu: 7 });
});
