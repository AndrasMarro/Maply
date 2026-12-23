import assert from "node:assert/strict";
import { test } from "node:test";

// Steht für den Android-Teil: eine Datei, in die der Dienst schreibt
let datei = "";
globalThis.isTauri = true;
globalThis.window = {
  __TAURI_INTERNALS__: {
    async invoke(befehl, was) {
      if (befehl.endsWith("leere")) datei = "";
      await new Promise((weiter) => setTimeout(weiter, 5));
      if (!befehl.endsWith("punkte")) return null;
      const text = datei.slice(was.ab);
      return { text: text.slice(0, text.lastIndexOf("\n") + 1) };
    },
  },
};
const { allePunkte, leerePunkte, neuePunkte } = await import("../src/geraet.ts");

test("Punkte des Dienstes kommen einmal, auch bei gleichzeitigen Fragen und halben Zeilen", async () => {
  datei = "1.5,8.59,46.64,5.0,1440.0\n2.5,8.59,46.65,5.0,NaN\n3.5,8.5";
  const [a, b] = await Promise.all([allePunkte(), neuePunkte()]);
  assert.deepEqual(a, [[1.5, 8.59, 46.64, 5, 1440], [2.5, 8.59, 46.65, 5, Number.NaN]]);
  assert.deepEqual(b, [], "nichts doppelt");
  datei += "9,46.66,5.0,1450.0\n";
  assert.deepEqual(await neuePunkte(), [[3.5, 8.59, 46.66, 5, 1450]], "die halbe Zeile kommt ganz nach");
  assert.equal((await allePunkte()).length, 3);
  await leerePunkte();
  datei = "4.5,8.59,46.67,5.0,NaN\n";
  assert.equal((await neuePunkte()).length, 1, "nach dem Leeren wieder von vorn");
});
