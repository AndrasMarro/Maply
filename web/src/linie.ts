import type { Punkt } from "./laden";

/** Abstand in Metern, genau genug für ein paar Dutzend Kilometer */
export const meter = ([a, b]: Punkt, [c, d]: Punkt) =>
  Math.hypot((a - c) * Math.cos((b * Math.PI) / 180), b - d) * 111_195;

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

/** Rundet die Ecken von Hand gesetzter Wege ab (zentripetale Catmull-Rom-Kurve). Alle Punkte bleiben auf dem Weg. */
export function glaette(punkte: Punkt[], stufen = 8): Punkt[] {
  if (punkte.length < 3) return punkte;
  const minus = (a: Punkt, b: Punkt): Punkt => [a[0] - b[0], a[1] - b[1]];
  const spiegle = (a: Punkt, b: Punkt): Punkt => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const alle = [spiegle(punkte[0], punkte[1]), ...punkte, spiegle(punkte.at(-1)!, punkte.at(-2)!)];
  const zeit = alle.slice(1).map((p, i) => Math.sqrt(Math.hypot(...minus(p, alle[i]))) || 1e-6);
  /** Richtung und Tempo der Kurve in einem Punkt */
  const schwung = (i: number) => {
    const [davor, danach] = [zeit[i - 1], zeit[i]];
    const [a, b, c] = [minus(alle[i], alle[i - 1]), minus(alle[i + 1], alle[i - 1]), minus(alle[i + 1], alle[i])];
    return [0, 1].map((k) => a[k] / davor - b[k] / (davor + danach) + c[k] / danach);
  };
  const kurve = [punkte[0]];
  for (let i = 1; i < alle.length - 2; i++) {
    const [p, q, m, n] = [alle[i], alle[i + 1], schwung(i), schwung(i + 1)];
    for (let s = 1; s <= stufen; s++) {
      const t = s / stufen;
      const [a, b, c, d] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, 3 * t ** 2 - 2 * t ** 3, t ** 3 - t ** 2];
      const stelle = (k: number) => a * p[k] + b * zeit[i] * m[k] + c * q[k] + d * zeit[i] * n[k];
      kurve.push(s === stufen ? q : [stelle(0), stelle(1)]);
    }
  }
  return kurve;
}

/** Ein Stück der Linie zwischen zwei Anteilen, rückwärts, wenn `von` grösser ist als `bis` */
export function abschnitt(linie: Punkt[], von: number, bis: number): Punkt[] {
  if (von === bis) return [stelleAuf(linie, von)];
  if (von > bis) return abschnitt(linie, bis, von).reverse();
  const davor = von > 0 ? wegBis(linie, von).length - 1 : 0;
  const rest = wegBis(linie, bis).slice(davor);
  return von > 0 ? [stelleAuf(linie, von), ...rest] : rest;
}
