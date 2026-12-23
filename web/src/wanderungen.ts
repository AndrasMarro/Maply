import type { Mitte } from "./auswahl";
import { distances } from "./core/core";
import { type Saison, schneefrei } from "./jahreszeit";
import { dekodiere, ladeDatei, type Punkt } from "./laden";
import { heute } from "./speicher";

export type Halt = { art: "zug" | "bus" | "tram" | "seilbahn" | "schiff"; name: string; meter: number };

/** Gegenstück zu `Wanderung` in `crates/data/src/wanderungen.rs` */
export type Wanderung = {
  id: string;
  /** Nummer auf den grünen Wegweisern */
  nr?: number;
  etappe?: number;
  route: string;
  von: string;
  nach: string;
  meter: number;
  auf: number;
  ab: number;
  /** Reine Gehzeit */
  minuten: number;
  tief: number;
  hoch: number;
  /** SAC-Skala 1 bis 6, fehlt ohne Angabe */
  schwer?: number;
  /** Die Wegkategorie stammt aus der amtlichen Wanderwegkarte. */
  amtlich?: boolean;
  /** Stufe laut OpenStreetMap, kann der amtlichen Karte widersprechen */
  osm?: number;
  /** Nur bei eigenen Touren */
  name?: string;
  /** Nur bei eigenen Touren: Anteil auf amtlichen Wanderwegen, 0 bis 1 */
  markiert?: number;
  kantone: string[];
  start?: Halt;
  ziel?: Halt;
  web?: string;
  linie: string;
  /** Höhen in gleichen Abständen */
  profil: number[];
};

export const ladeWanderungen = () => ladeDatei<Wanderung[]>("wanderungen");

// Nach Objekt und nicht nach Kennung: Eine geänderte Tour behält ihre Kennung, aber nicht ihre Linie.
const linien = new WeakMap<Wanderung, Punkt[]>();
export function linieVon(w: Wanderung): Punkt[] {
  let linie = linien.get(w);
  if (!linie) linien.set(w, (linie = dekodiere(w.linie)));
  return linie;
}

export const FAHRT = { zug: "Zug", bus: "Bus", tram: "Tram", seilbahn: "Seilbahn", schiff: "Schiff" } as const;

export const titel = (w: Wanderung) =>
  w.name ?? (w.von === w.nach ? `Rundweg ab ${w.von}` : `${w.von} – ${w.nach}`);
export const kilometer = (meter: number) => `${(meter / 1000).toFixed(1).replace(".", ",")} km`;
export const dauer = (minuten: number) =>
  minuten < 60 ? `${minuten} min` : `${Math.floor(minuten / 60)} h ${String(minuten % 60).padStart(2, "0")} min`;

export const uhrzeit = (ms: number) => new Date(ms).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });

/** Die Farben der Wegweiser: gelb, weiss-rot-weiss und weiss-blau-weiss */
export const wegart = (schwer?: number) =>
  !schwer ? undefined : schwer === 1 ? "Wanderweg" : schwer <= 3 ? "Bergwanderweg" : "Alpinwanderweg";

/** Aus der amtlichen Karte allein kennt man nur die Kategorie und nicht die genaue Stufe. */
export const nurKategorie = (w: Wanderung) => Boolean(w.amtlich && !w.osm && w.schwer !== 1);
/** Für Listen: «T2», oder «Bergwanderweg», wenn die Stufe offen ist */
export const stufe = (w: Wanderung) => (nurKategorie(w) ? wegart(w.schwer) : w.schwer && `T${w.schwer}`);

export type Filter = {
  minuten: number;
  meter: number;
  auf: number;
  schwer: number;
  saison: boolean;
  bahn: boolean;
  /** Nur die Etappen dieser Route, alle anderen Filter ruhen dann */
  route?: string;
};
/** 0 heisst egal */
export const OHNE_FILTER: Filter = { minuten: 0, meter: 0, auf: 0, schwer: 0, saison: true, bahn: false };

/** Mischt jeden Tag anders, aber über den Tag gleich. */
function los(id: string) {
  let h = 2166136261;
  for (const z of heute() + id) h = Math.imul(h ^ z.charCodeAt(0), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/** Die Stelle nach einem Anteil des Wegs, 0 ist der Start und 1 das Ziel */
export function stelleAuf(linie: Punkt[], anteil: number): Punkt {
  // Auf so kurzen Stücken genügt die ebene Rechnung mit verkürzter Länge.
  const laengen = linie.slice(1).map(([lon, lat], i) => {
    const [l, b] = linie[i];
    return Math.hypot((lon - l) * Math.cos((lat * Math.PI) / 180), lat - b);
  });
  let rest = anteil * laengen.reduce((a, b) => a + b, 0);
  const i = laengen.findIndex((l) => (rest -= l) <= 0);
  if (i < 0) return linie.at(-1)!;
  const t = 1 + rest / (laengen[i] || 1);
  const [a, b] = [linie[i], linie[i + 1]];
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

export type Fund = { w: Wanderung; meter?: number };

export type Gebiet = { kanton?: string; umkreis?: { mitte: Mitte; km: number } };

/** Nach Entfernung vom Mittelpunkt, ohne ihn jeden Tag neu gemischt, mit den bekannten Strecken zuoberst */
export function suche(alle: Wanderung[], f: Filter, saison: Saison, { kanton, umkreis }: Gebiet): Fund[] {
  if (f.route) {
    const etappen = alle.filter((w) => w.route === f.route);
    return etappen.sort((a, b) => (a.etappe ?? 0) - (b.etappe ?? 0)).map((w) => ({ w }));
  }
  const passend = alle.filter(
    (w) =>
      (!kanton || w.kantone.includes(kanton)) &&
      (!f.minuten || w.minuten <= f.minuten) &&
      (!f.meter || w.meter <= f.meter) &&
      (!f.auf || w.auf <= f.auf) &&
      (!f.schwer || (w.schwer && w.schwer <= f.schwer)) &&
      (!f.saison || schneefrei(w.hoch, saison)) &&
      (!f.bahn || (w.start?.art === "zug" && w.ziel?.art === "zug")),
  );
  let funde: Fund[];
  if (umkreis) {
    const { mitte, km } = umkreis;
    const starts = Float64Array.from(passend.flatMap((w) => linieVon(w)[0]));
    const meter = distances(starts, mitte.lon, mitte.lat);
    funde = passend
      .map((w, i) => ({ w, meter: meter[i] }))
      .filter((t) => t.meter <= km * 1000)
      .sort((a, b) => a.meter - b.meter);
  } else {
    funde = passend
      .map((w) => ({ w }))
      .sort((a, b) => Number(Boolean(a.w.nr)) - Number(Boolean(b.w.nr)) || los(a.w.id) - los(b.w.id));
  }
  // Auf manchen Etappen laufen mehrere Routen, zum Beispiel ViaSuworow und Trans Swiss Trail. Eine genügt.
  const gesehen = new Set<string>();
  return funde.filter(({ w }) => {
    const strecke = [w.von, w.nach].sort().join("|") + Math.round(w.meter / 500);
    return !gesehen.has(strecke) && gesehen.add(strecke);
  });
}
