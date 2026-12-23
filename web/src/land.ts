export type Land = "ch" | "at";

type Angaben = {
  name: string;
  ganz: string;
  /** West, Süd, Ost, Nord */
  rahmen: [number, number, number, number];
  /** So weit lässt sich die Karte schieben, genug Rand auch für hohe Bildschirme */
  spielraum: [number, number, number, number];
  /** Ordner unter `daten/`, mit Schrägstrich */
  ordner: string;
  region: string;
  regionen: string;
};

export const LAENDER: Record<Land, Angaben> = {
  ch: {
    name: "Schweiz",
    ganz: "Ganze Schweiz",
    rahmen: [5.9, 45.8, 10.55, 47.85],
    spielraum: [1, 43, 15.5, 50.5],
    ordner: "",
    region: "Kanton",
    regionen: "Kantone",
  },
  at: {
    name: "Österreich",
    ganz: "Ganz Österreich",
    rahmen: [9.5, 46.35, 17.2, 49.05],
    spielraum: [1.5, 41, 25, 54],
    ordner: "at/",
    region: "Bundesland",
    regionen: "Bundesländer",
  },
};

const SCHLUESSEL = "maply.land";
const GEPAECK = "maply.oeffne";

function lies(): Land {
  try {
    return localStorage.getItem(SCHLUESSEL) === "at" ? "at" : "ch";
  } catch {
    return "ch";
  }
}

/** Das Land, das man gerade anschaut. Es ändert sich nur mit `wechsle`. */
export const LAND = lies();
export const HIER = LAENDER[LAND];

/**
 * Lädt Maply im anderen Land neu. Karten, Orte und Dienste hängen alle am Land, so passt danach alles zusammen.
 * `oeffne` geht dort gleich auf.
 */
export function wechsle(land: Land, oeffne?: object) {
  try {
    localStorage.setItem(SCHLUESSEL, land);
    if (oeffne) sessionStorage.setItem(GEPAECK, JSON.stringify(oeffne));
  } catch (e) {
    // Ohne Speicher käme man nach dem Laden wieder im selben Land an.
    return console.error("Land", e);
  }
  location.reload();
}

/** Was nach dem Wechsel aufgehen soll, nur beim ersten Aufruf */
export function gepaeck<T>(): T | undefined {
  try {
    const text = sessionStorage.getItem(GEPAECK);
    sessionStorage.removeItem(GEPAECK);
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

export const liegtIn = ([west, sued, ost, nord]: Angaben["rahmen"], { lon, lat }: { lon: number; lat: number }) =>
  lon >= west && lon <= ost && lat >= sued && lat <= nord;
