/** Rechnen mit dem Umriss eines Landes. Ohne Importe, damit der Test in `tests/` es direkt laden kann. */

type Punkt = number[];

/** Ob ein Punkt im geschlossenen Ring liegt */
export function imRing(ring: Punkt[], x: number, y: number) {
  let drin = false;
  for (let i = 1; i < ring.length; i++) {
    const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) drin = !drin;
  }
  return drin;
}

/** Länge und Breite als Anteil der Weltkarte, von Westen und von Norden her */
export const aufWelt = ([lon, lat]: Punkt): Punkt => [
  (lon + 180) / 360,
  (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
];

/** Wie eine Kachel zu einem Umriss aus `aufWelt` liegt. «rand» heisst: Die Grenze läuft durch oder ganz knapp daneben. */
export function lage(ring: Punkt[], z: number, x: number, y: number): "innen" | "aussen" | "rand" {
  const n = 2 ** z;
  const [west, nord, ost, sued] = [x / n, y / n, (x + 1) / n, (y + 1) / n];
  for (let i = 1; i < ring.length; i++) {
    const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]];
    if (Math.max(ax, bx) >= west && Math.min(ax, bx) <= ost && Math.max(ay, by) >= nord && Math.min(ay, by) <= sued) return "rand";
  }
  return imRing(ring, (west + ost) / 2, (nord + sued) / 2) ? "innen" : "aussen";
}

/** Das Stück eines Rings von der Stelle bei `a` bis zu der bei `b`, in der Richtung des Rings */
function bogen(ring: Punkt[], a: Punkt, b: Punkt) {
  const offen = ring.slice(1);
  const bei = ([x, y]: Punkt) => {
    const weit = offen.map(([px, py]) => ((px - x) * 0.68) ** 2 + (py - y) ** 2);
    return weit.indexOf(Math.min(...weit));
  };
  const [i, j] = [bei(a), bei(b)];
  return i <= j ? offen.slice(i, j + 1) : [...offen.slice(i), ...offen.slice(0, j + 1)];
}
/** Gegen den Uhrzeigersinn */
const links = (ring: Punkt[]) =>
  ring.reduce((summe, [x, y], i) => summe + (i ? (x - ring[i - 1][0]) * (y + ring[i - 1][1]) : 0), 0) < 0 ? ring : ring.toReversed();

/** Wo sich die Grenzen der Schweiz, Österreichs und Liechtensteins treffen, von Norden nach Süden */
const [BODENSEE, RHEIN, NAAFKOPF, DREILAENDERECK] = [[9.557, 47.502], [9.53, 47.27], [9.607, 47.06], [10.47, 46.855]];

/**
 * Die Schweiz und Österreich als eine Fläche, dazu Liechtenstein als Insel darin. Als zwei Löcher nebeneinander würden
 * sich die Umrisse ein wenig überlappen, und die Karte füllt dann das falsche.
 */
export function vereint(schweiz: Punkt[], oesterreich: Punkt[]): { aussen: Punkt[]; insel: Punkt[] } {
  const [ch, at] = [links(schweiz), links(oesterreich)];
  const zu = (ring: Punkt[]) => [...ring, ring[0]];
  return {
    aussen: zu([...bogen(ch, BODENSEE, DREILAENDERECK), ...bogen(at, DREILAENDERECK, BODENSEE)]),
    insel: zu([...bogen(ch, NAAFKOPF, RHEIN), ...bogen(at, RHEIN, NAAFKOPF)]),
  };
}
