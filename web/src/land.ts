import oesterreich from "./oesterreich.json";
import { imRing, vereint } from "./ring";
import schweiz from "./schweiz.json";

export type Land = "ch" | "at" | "li";
type Rahmen = [west: number, sued: number, ost: number, nord: number];

type Angaben = {
  name: string;
  ganz: string;
  rahmen: Rahmen;
  /** Ordner unter `daten/`, mit Schrägstrich */
  ordner: string;
  region: string;
  regionen: string;
  /** Die Grenze als geschlossener Ring */
  umriss: number[][];
};

/** Rundherum um alle Länder, dazu die Lücke zwischen der Schweiz und Österreich: Liechtenstein */
export const { aussen: AUSSENGRENZE, insel: LIECHTENSTEIN } = vereint(schweiz, oesterreich);

export const LAENDER: Record<Land, Angaben> = {
  ch: {
    name: "Schweiz",
    ganz: "Ganze Schweiz",
    rahmen: [5.9, 45.8, 10.55, 47.85],
    ordner: "",
    region: "Kanton",
    regionen: "Kantone",
    umriss: schweiz,
  },
  at: {
    name: "Österreich",
    ganz: "Ganz Österreich",
    rahmen: [9.5, 46.35, 17.2, 49.05],
    ordner: "at/",
    region: "Bundesland",
    regionen: "Bundesländer",
    umriss: oesterreich,
  },
  li: {
    name: "Liechtenstein",
    ganz: "Ganz Liechtenstein",
    rahmen: [9.47, 47.04, 9.64, 47.28],
    ordner: "li/",
    region: "Fürstentum",
    regionen: "Fürstentum",
    umriss: LIECHTENSTEIN,
  },
};
export const ALLE_LAENDER = Object.keys(LAENDER) as Land[];

/** Alle Länder zusammen, weiter weg geht die Karte nicht */
export const GANZE_KARTE: Rahmen = [5.9, 45.8, 17.2, 49.05];
/** So weit lässt sich die Karte schieben, genug Rand auch für hohe Bildschirme */
export const SPIELRAUM: Rahmen = [1, 41, 25, 54];

const SCHLUESSEL = "maply.land";

function lies(): Land {
  try {
    const land = localStorage.getItem(SCHLUESSEL) as Land;
    return ALLE_LAENDER.includes(land) ? land : "ch";
  } catch {
    return "ch";
  }
}

/**
 * Das Land, in dem man sich gerade umschaut. Alle liegen auf derselben Karte, aber Kantonswahl, Ausflugsideen und
 * Schlachten gelten für eines. Diese Werte ändern sich mit `stelleUm`, darum immer frisch lesen und nicht ableiten.
 */
export let LAND = lies();
export let HIER = LAENDER[LAND];

/** Nur die App ruft das auf, weil danach alles neu gezeichnet werden muss. */
export function stelleUm(land: Land) {
  LAND = land;
  HIER = LAENDER[land];
  try {
    localStorage.setItem(SCHLUESSEL, land);
  } catch {
    // Ohne Speicher beginnt der nächste Besuch wieder in der Schweiz.
  }
}

/** In welchem Land eine Stelle liegt, weder noch zum Beispiel in Liechtenstein */
export const landBei = ({ lon, lat }: { lon: number; lat: number }) =>
  ALLE_LAENDER.find((l) => imRing(LAENDER[l].umriss, lon, lat));

export const liegtIn = ([west, sued, ost, nord]: Rahmen, { lon, lat }: { lon: number; lat: number }) =>
  lon >= west && lon <= ost && lat >= sued && lat <= nord;
