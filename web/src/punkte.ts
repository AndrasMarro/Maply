/** Welche Orte bei welchem Zoom eine Nadel bekommen: zuerst die wichtigen, beim Näherkommen die übrigen. */

/** Mindestabstand zweier Nadeln in Pixeln. Bis zur nächsten Zoomstufe wächst er auf das Doppelte. */
const ABSTAND = 64;
const VON = 5;
/** Ab hier hat jeder Ort seine Nadel. */
export const ALLE_AB = 18;

type Stelle = { lon: number; lat: number };

/** Zoom, ab dem jeder Ort erscheint. `rang` sagt, was wichtiger ist. */
export function abZoom<T extends Stelle>(orte: T[], rang: (o: T) => number): Uint8Array {
  const ab = new Uint8Array(orte.length).fill(ALLE_AB);
  // Lage auf der Weltkarte von 0 bis 1
  const x = Float64Array.from(orte, (o) => o.lon / 360 + 0.5);
  const y = Float64Array.from(orte, (o) => 0.5 - Math.asinh(Math.tan((o.lat * Math.PI) / 180)) / (2 * Math.PI));
  const gewicht = Float64Array.from(orte, rang);
  let offen = Array.from(orte.keys()).sort((a, b) => gewicht[b] - gewicht[a]);
  const gesetzt: number[] = [];
  for (let zoom = VON; zoom < ALLE_AB; zoom++) {
    const felder = (512 * 2 ** zoom) / ABSTAND;
    const raster = new Map<number, number[]>();
    const nummer = (i: number, dx = 0, dy = 0) => (Math.floor(x[i] * felder) + dx) * 2 ** 24 + Math.floor(y[i] * felder) + dy;
    const setze = (i: number) => {
      const feld = raster.get(nummer(i));
      if (feld) feld.push(i);
      else raster.set(nummer(i), [i]);
    };
    const frei = (i: number) => {
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (const j of raster.get(nummer(i, dx, dy)) ?? [])
            if (Math.hypot(x[i] - x[j], y[i] - y[j]) * felder < 1) return false;
      return true;
    };
    gesetzt.forEach(setze);
    offen = offen.filter((i) => {
      if (!frei(i)) return true;
      ab[i] = zoom;
      setze(i);
      gesetzt.push(i);
      return false;
    });
  }
  return ab;
}
