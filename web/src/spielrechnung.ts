import { along, Fog } from "./core/core";
import type { Besuche } from "./besucht";
import { ALLE, landVon } from "./kantone";
import type { Punkt } from "./laden";
import { ALLE_LAENDER, LAENDER } from "./land";
import { type Art, MILITAER, type Ort } from "./orte";
import type { Wege } from "./spiel";
import { linieVon, type Wanderung } from "./wanderungen";

/** So nah am Weg gilt ein Ort als gesehen. */
const NAH_M = 150;

export type Abzeichen = { name: string; wert: number; einheit: string; stufen: [number, number, number] };
export type Stand = {
  gesammelt: ReadonlySet<string>;
  wege: Wege;
  /** Felder von einem Quadratkilometer */
  aufgedeckt: number;
  abzeichen: Abzeichen[];
  /** Gesammelte Orte pro Kanton oder Bundesland. 0 heisst durchgewandert, ohne etwas zu sammeln. */
  kantone: Map<string, number>;
};

/** Wie viele der drei Stufen erreicht sind */
export const stufe = ({ wert, stufen }: Abzeichen) => stufen.filter((s) => wert >= s).length;

const THEMEN: { name: string; arten: Art[]; stufen: [number, number, number] }[] = [
  { name: "Burgen und Ruinen", arten: ["burg", "ruine"], stufen: [1, 10, 40] },
  { name: "Hütten", arten: ["huette"], stufen: [1, 5, 20] },
  { name: "Aussichtspunkte", arten: ["aussicht"], stufen: [1, 10, 40] },
  { name: "Denkmäler", arten: ["denkmal"], stufen: [1, 10, 40] },
  { name: "Seen und Wasserfälle", arten: ["natur"], stufen: [1, 5, 20] },
  { name: "Museen und Erlebnisse", arten: ["museum", "erlebnis"], stufen: [1, 5, 20] },
  { name: "Kirchen und Staatsbauten", arten: ["kirche", "staat"], stufen: [1, 10, 40] },
  { name: "Lost Places", arten: ["lost"], stufen: [1, 3, 10] },
];

/**
 * Der Spielstand entsteht jedes Mal neu aus dem, was schon gespeichert ist. Darum stimmt er auch auf einem
 * zweiten Gerät. Erst aufrufen, wenn der Rechenkern geladen ist.
 */
export function berechne(touren: Wanderung[], besuche: Besuche, orte: Ort[], militaer: boolean): Stand {
  const zaehlbar = new Map(orte.map((o) => [o.id, o]));
  for (const { ort } of Object.values(besuche)) zaehlbar.set(ort.id, ort);
  const erlaubt = [...zaehlbar.values()].filter((o) => militaer || !MILITAER.includes(o.art) || besuche[o.id]);
  const lonlat = Float64Array.from(erlaubt.flatMap((o) => [o.lon, o.lat]));

  const linien = touren.map(linieVon);
  const gesammelt = new Set(erlaubt.filter((o) => besuche[o.id]).map((o) => o.id));
  for (const linie of linien) {
    const treffer = along(Float64Array.from(linie.flat()), lonlat, NAH_M);
    for (let i = 0; i < treffer.length; i += 3) gesammelt.add(erlaubt[treffer[i]].id);
  }

  const stuecke: Punkt[][] = [...linien, ...Object.values(besuche).map(({ ort }): Punkt[] => [[ort.lon, ort.lat]])];
  let nummer = 0;
  const anfaenge = Uint32Array.from(stuecke, (s) => (nummer += s.length) - s.length);
  const wege = { lonlat: Float64Array.from(stuecke.flat(2)), anfaenge };
  const nebel = new Fog(wege.lonlat, wege.anfaenge);
  const aufgedeckt = nebel.squares();
  nebel.free();

  const habe = erlaubt.filter((o) => gesammelt.has(o.id));
  const kantone = new Map(touren.flatMap((w) => w.kantone.filter((k) => landVon(k)).map((k): [string, number] => [k, 0])));
  for (const { kanton } of habe) if (kanton && landVon(kanton)) kantone.set(kanton, (kantone.get(kanton) ?? 0) + 1);
  const zahl = (arten: Art[]) => habe.filter((o) => arten.includes(o.art)).length;
  const summe = (was: "meter" | "auf") => touren.reduce((s, w) => s + w[was], 0);

  const abzeichen: Abzeichen[] = [
    { name: "Entdecken", wert: aufgedeckt, einheit: "km²", stufen: [10, 100, 1000] },
    { name: "Strecke", wert: Math.floor(summe("meter") / 1000), einheit: "km", stufen: [10, 100, 500] },
    // Pilatus, Dufourspitze, Mount Everest
    { name: "Aufstieg", wert: summe("auf"), einheit: "m", stufen: [2128, 4634, 8849] },
    ...ALLE_LAENDER.flatMap((l): Abzeichen | [] => {
      const alle = Object.keys(ALLE[l]);
      // Liechtenstein ist eine einzige Region, da gibt es keine drei Stufen.
      if (alle.length < 3) return [];
      return { name: LAENDER[l].regionen, wert: alle.filter((k) => kantone.has(k)).length, einheit: "", stufen: [3, Math.ceil(alle.length / 2), alle.length] };
    }),
    ...THEMEN.map(({ name, arten, stufen }): Abzeichen => ({ name, wert: zahl(arten), einheit: "", stufen })),
    ...(militaer ? [{ name: "Geschichte und Militär", wert: zahl(MILITAER), einheit: "", stufen: [1, 10, 50] } as Abzeichen] : []),
  ];
  return { gesammelt, wege, aufgedeckt, abzeichen, kantone };
}
