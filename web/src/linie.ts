import type { Punkt } from "./laden";

/** Auf so kurzen Stücken genügt die ebene Rechnung mit verkürzter Länge. */
const laengen = (linie: Punkt[]) =>
  linie.slice(1).map(([lon, lat], i) => {
    const [l, b] = linie[i];
    return Math.hypot((lon - l) * Math.cos((lat * Math.PI) / 180), lat - b);
  });

/** Die Stelle nach einem Anteil des Wegs, 0 ist der Start und 1 das Ziel */
export function stelleAuf(linie: Punkt[], anteil: number): Punkt {
  const stuecke = laengen(linie);
  let rest = anteil * stuecke.reduce((a, b) => a + b, 0);
  const i = stuecke.findIndex((l) => (rest -= l) <= 0);
  if (i < 0) return linie.at(-1)!;
  const t = 1 + rest / (stuecke[i] || 1);
  const [a, b] = [linie[i], linie[i + 1]];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

/** Der Weg vom Start bis zu einem Anteil. Alle Punkte davor behalten ihren Platz in der Liste. */
export function wegBis(linie: Punkt[], anteil: number): Punkt[] {
  let bisher = 0;
  const stuecke = laengen(linie);
  const ziel = anteil * stuecke.reduce((a, b) => a + b, 0);
  const davor = anteil <= 0 || linie.length < 2 ? 0 : 1 + stuecke.filter((l) => (bisher += l) < ziel).length;
  return [...linie.slice(0, davor), stelleAuf(linie, anteil)];
}

/** Ein Stück der Linie zwischen zwei Anteilen, rückwärts, wenn `von` grösser ist als `bis` */
export function abschnitt(linie: Punkt[], von: number, bis: number): Punkt[] {
  if (von === bis) return [stelleAuf(linie, von)];
  if (von > bis) return abschnitt(linie, bis, von).reverse();
  const davor = von > 0 ? wegBis(linie, von).length - 1 : 0;
  const rest = wegBis(linie, bis).slice(davor);
  return von > 0 ? [stelleAuf(linie, von), ...rest] : rest;
}
