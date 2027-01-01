import { reiz } from "./ausflug";
import { wegkarte, wegkategorie } from "./bund";
import { distances, nearest_trail, walked_twice } from "./core/core";
import { bahnhof } from "./fahrplan";
import { type Fussweg, fusswegDurch, type Stelle } from "./fussweg";
import { type Saison, schneefrei } from "./jahreszeit";
import { landBei } from "./land";
import type { Art, Ort } from "./orte";
import type { Wegpunkt } from "./touren";
import { ladeWanderungen, linieVon } from "./wanderungen";

export type Runde = { punkte: Wegpunkt[]; name: string; weg: Fussweg };

/** Fehler mit einer Meldung, die man so anzeigen kann */
export class KeineRunde extends Error {}

const RICHTUNGEN = 12;
/** So oft fragt Maply höchstens nach einem Weg, mit Abstand, weil der Dienst gratis ist. */
const VERSUCHE = 7;
const ABSTAND_MS = 1100;
/** Meter pro Minute, mit etwas Auf und Ab */
const TEMPO = 58;
/** Wege sind länger als die gerade Linie von Punkt zu Punkt. */
const UMWEG = 1.35;
/** So viel davon darf man doppelt gehen. */
const DOPPELT = 0.25;
/** So viel soll in der Schweiz auf amtlichen Wanderwegen liegen. */
const AMTLICH = 0.55;
const GRAD_M = 111_195;

/** Was an einer Runde Freude macht. Museen und Rathäuser liegen meist mitten in der Stadt. */
const AM_WEG: Art[] = ["aussicht", "burg", "ruine", "natur", "denkmal", "huette", "lost"];

/** Welche Richtungen an einem Bahnhof schon dran waren */
const gezeigt = new Map<string, Set<number>>();

/** Fünf Punkte auf einem Kreis, der durch den Start geht und in der Himmelsrichtung `n` von 12 liegt */
function kreis(start: Stelle, n: number, radius: number): Stelle[] {
  const mitte = (n / RICHTUNGEN) * 2 * Math.PI;
  return [1, 2, 3, 4, 5].map((i) => {
    const winkel = mitte + Math.PI + (i / 6) * 2 * Math.PI;
    const ost = radius * (Math.sin(mitte) + Math.sin(winkel));
    const nord = radius * (Math.cos(mitte) + Math.cos(winkel));
    return { lon: start.lon + ost / (GRAD_M * Math.cos((start.lat * Math.PI) / 180)), lat: start.lat + nord / GRAD_M };
  });
}

/** Sucht zu jedem Punkt die nächste Stelle auf einem Wanderweg, höchstens `weit` Meter daneben. */
type Anleger = (punkte: Stelle[], weit: number) => (Stelle | undefined)[];

/** In der Schweiz zählt die amtliche Karte, in Österreich die Linien der bekannten Wanderungen. */
async function anlegerBei(start: Stelle, umkreis: number, land: "ch" | "li" | "at", signal: AbortSignal): Promise<Anleger> {
  if (land !== "at") {
    const karte = await wegkarte([[start.lon, start.lat]], signal, umkreis);
    if (karte)
      return (punkte, weit) => {
        const p = nearest_trail(karte.rgba, karte.breite, karte.rahmen, Float64Array.from(punkte.flatMap((s) => [s.lon, s.lat])), weit);
        return punkte.map((_, i) => (Number.isNaN(p[2 * i]) ? undefined : { lon: p[2 * i], lat: p[2 * i + 1] }));
      };
  }
  const linien = (await ladeWanderungen(land)).flatMap(linieVon);
  const weit = distances(Float64Array.from(linien.flat()), start.lon, start.lat);
  const nah = linien.filter((_, i) => weit[i] < umkreis);
  const flach = Float64Array.from(nah.flat());
  return (punkte, hoechstens) =>
    punkte.map((s) => {
      const meter = distances(flach, s.lon, s.lat);
      let n = -1;
      meter.forEach((m, i) => m <= hoechstens && (n < 0 || m < meter[n]) && (n = i));
      return n < 0 ? undefined : { lon: nah[n][0], lat: nah[n][1] };
    });
}

/** Legt die Runde auf Wanderwege und an höchstens zwei sehenswerten Orten vorbei. */
function entwurf(start: Stelle, n: number, radius: number, orte: Ort[], anleger: Anleger) {
  const rund = kreis(start, n, radius);
  const punkte: (Wegpunkt | undefined)[] = anleger(rund, radius * 0.45);
  let wert = punkte.filter(Boolean).length * 3;
  const nah = rund.map((s) => {
    const breite = Math.cos((s.lat * Math.PI) / 180);
    return orte.filter((o) => Math.hypot((o.lon - s.lon) * breite, o.lat - s.lat) * GRAD_M < radius * 0.35).sort((a, b) => reiz(b) - reiz(a))[0];
  });
  const besuche = nah.map((o, i) => ({ o, i })).filter(({ o }) => o && reiz(o) >= 1);
  for (const { o, i } of besuche.sort((a, b) => reiz(b.o) - reiz(a.o)).slice(0, 2)) {
    punkte[i] = { lon: o.lon, lat: o.lat, name: o.name };
    wert += Math.min(6, reiz(o));
  }
  // Ohne Wanderweg in der Nähe bleibt der Punkt weg, sonst führt die Runde in ein Feld und zurück.
  return { n, radius, wert, punkte: punkte.filter((p) => p !== undefined) };
}

/** Sucht eine Rundwanderung ab einem Bahnhof. Jeder weitere Aufruf geht in eine andere Richtung. */
export async function sucheRunde(von: string, minuten: number, alle: Ort[], saison: Saison, signal: AbortSignal): Promise<Runde> {
  const start = await bahnhof(von, signal);
  const land = start && landBei(start);
  if (!start || !land) throw new KeineRunde(`«${von}» kennt der Fahrplan nicht. Schreib den Bahnhof aus.`);
  const orte = alle.filter((o) => o.name && AM_WEG.includes(o.art) && Math.abs(o.lat - start.lat) < 0.2 && Math.abs(o.lon - start.lon) < 0.3);
  const radius = (minuten * TEMPO) / (6 * UMWEG);
  const anleger = await anlegerBei(start, 3.2 * radius, land, signal);

  const schluessel = `${start.name} ${minuten}`;
  let vorbei = gezeigt.get(schluessel);
  if (!vorbei || vorbei.size > RICHTUNGEN - 3) gezeigt.set(schluessel, (vorbei = new Set()));
  const schonDran = vorbei;
  const entwuerfe = Array.from({ length: RICHTUNGEN }, (_, n) => entwurf(start, n, radius, orte, anleger))
    .filter(({ n, punkte }) => !schonDran.has(n) && punkte.length > 1)
    // Ein bisschen Zufall, damit nicht alle mit derselben Runde beginnen
    .map((e) => ({ ...e, wert: e.wert + Math.random() * 3 }))
    .sort((a, b) => b.wert - a.wert);

  let naechste = 0;
  let beste: (Runde & { mangel: number; n: number }) | undefined;
  for (let versuch = 0; versuch < VERSUCHE && entwuerfe.length; versuch++) {
    await new Promise((fertig) => setTimeout(fertig, Math.max(0, naechste - Date.now())));
    signal.throwIfAborted();
    naechste = Date.now() + ABSTAND_MS;
    const e = entwuerfe.shift()!;
    const halt = { lon: start.lon, lat: start.lat, name: start.name };
    const punkte = [halt, ...e.punkte, halt];
    const weg = await fusswegDurch(punkte);
    const h = weg.hoehen;
    // Liegt schon der Bahnhof im Schnee, ist er kein Hindernis.
    if (h && !schneefrei(h.hoch, saison) && schneefrei(h.profil[0], saison)) continue;
    const verhaeltnis = weg.minuten / minuten;
    const doppelt = walked_twice(Float64Array.from(weg.linie.flat()));
    const amtlich = land === "at" ? AMTLICH : ((await wegkategorie(weg.linie, signal).catch(() => undefined))?.anteil ?? 0);
    const mangel = Math.abs(Math.log(verhaeltnis)) + Math.max(0, doppelt - 0.1) * 2 + Math.max(0, AMTLICH - amtlich);
    const namen = e.punkte.flatMap((p) => p.name ?? []);
    if (!beste || mangel < beste.mangel)
      beste = { punkte, name: `Rundweg ab ${start.name}${namen.length ? ` über ${namen[0]}` : ""}`, weg, mangel, n: e.n };
    const gut = verhaeltnis > 0.8 && verhaeltnis < 1.25;
    if (gut && doppelt < DOPPELT && amtlich >= AMTLICH) break;
    // Die Richtung ist gut, nur die Länge nicht: Der Kreis wird grösser oder kleiner.
    if (!gut && doppelt < DOPPELT && e.radius === radius)
      entwuerfe.unshift({ ...entwurf(start, e.n, radius * Math.min(1.6, Math.max(0.4, 1 / verhaeltnis)), orte, anleger) });
  }
  if (!beste || beste.mangel > 0.8)
    throw new KeineRunde(`Rund um ${start.name} findet sich gerade keine gute Runde. Nimm eine andere Dauer oder einen Bahnhof in der Nähe.`);
  schonDran.add(beste.n);
  return beste;
}
