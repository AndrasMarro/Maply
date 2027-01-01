import { reiz } from "./ausflug";
import { schiessplaetzeAn, sperrungenAn } from "./bund";
import { day_score, distances, sun_times } from "./core/core";
import { bahnhof, fahrplanland, ortszeit, spaeter, type Verbindung, verbindungen } from "./fahrplan";
import { jetzt, schneefrei } from "./jahreszeit";
import { landBei } from "./land";
import { stelleAuf } from "./linie";
import { ladeOrte, type Ort } from "./orte";
import { type Werte, vorhersage } from "./vorhersage";
import { amWeg, ladeWanderungen, linieVon, los, type Wanderung } from "./wanderungen";

/** Luftlinie vom Bahnhof zum Start. Was weiter weg ist, lohnt sich für einen Tag selten. */
const WEIT = 90_000;
/** Länger soll die Hinreise nicht dauern. */
const HINREISE = 150;
export const PAUSE = 45;
/** So viele Wanderungen vergleicht Maply beim Wetter, und so viele höchstens beim Fahrplan. */
const VERGLICHEN = 12;
const GEFRAGT = 5;
/** Darunter ist es draussen ungemütlich. */
export const UNGEMUETLICH = 50;

export type Vorschlag = {
  tag: string;
  ab: string;
  w: Wanderung;
  /** Das Sehenswerteste am Weg */
  ort?: Ort;
  /** Das Wetter von 10 bis 16 Uhr, Stunde für Stunde */
  wetter: Werte[];
  urteil: number;
  hin: Verbindung;
  zurueck: Verbindung;
  amZiel: string;
  sonneBis: string;
  /** Bei schlechtem Wetter: Museen in der Nähe */
  drinnen: Ort[];
};

/** Fehler mit einer Meldung, die man so anzeigen kann */
export class Nichts extends Error {}

const TAG = 86_400_000;
/** Reicht das Licht heute nicht mehr, geht es um morgen. */
export function naechsterMoeglicher() {
  const jetzt = ortszeit(Date.now());
  return jetzt.slice(11) < "10:30" ? jetzt.slice(0, 10) : ortszeit(Date.now() + TAG).slice(0, 10);
}

const gehzeit = (meter: number) => Math.ceil(meter / 70);

/** Zu Fuss vom Halt zum Start, dann die Wanderung mit Pause */
const fertigUm = (w: Wanderung, hin: Verbindung) => spaeter(hin.an, gehzeit(w.start!.meter) + w.minuten + PAUSE);

/**
 * Sucht für einen Tag die Wanderung, die zu Wetter, Tageslicht, Jahreszeit und Fahrplan passt. `ohne` sind
 * Kennungen, die nicht mehr in Frage kommen.
 */
export async function sucheVorschlag(von: string, tag: string, ohne: Set<string>, signal: AbortSignal): Promise<Vorschlag> {
  const heim = await bahnhof(von, signal);
  const land = heim && landBei(heim);
  if (!heim || !land) throw new Nichts(`«${von}» kennt der Fahrplan nicht. Schreib den Bahnhof aus.`);
  const routen = (await Promise.all((land === "li" ? (["li", "ch"] as const) : [land]).map(ladeWanderungen))).flat();
  const saison = jetzt(new Date(`${tag}T12:00`));
  const [auf, unter] = sun_times(heim.lon, heim.lat, Date.parse(tag) / TAG);
  // Hin- und Rückreise und die Pause brauchen auch Licht.
  const laengstens = Math.min(330, (unter - auf) / 60_000 - 240);
  const meter = distances(Float64Array.from(routen.flatMap((w) => linieVon(w)[0])), heim.lon, heim.lat);
  const moeglich = routen
    .map((w, i) => ({ w, gewicht: (los(w.id) / 2 ** 32) * (1 - meter[i] / WEIT) + (w.nr ? 0 : 0.1) }))
    .filter(
      ({ w }, i) =>
        meter[i] < WEIT &&
        w.start &&
        w.ziel &&
        w.minuten >= 75 &&
        w.minuten <= laengstens &&
        (w.schwer ?? 9) <= 3 &&
        schneefrei(w.hoch, saison) &&
        !ohne.has(w.id),
    )
    .sort((a, b) => b.gewicht - a.gewicht)
    .slice(0, VERGLICHEN)
    .map(({ w }) => w);
  if (!moeglich.length) throw new Nichts(`Rund um ${heim.name} passt an diesem Tag keine Wanderung mehr. Nimm einen anderen Tag oder einen anderen Bahnhof.`);

  const mitten = moeglich.map((w) => {
    const [lon, lat] = stelleAuf(linieVon(w), 0.5);
    return { lon, lat, hoehe: Math.round((w.tief + w.hoch) / 2) };
  });
  const wetter = await vorhersage(mitten, `${tag}T10:00`, `${tag}T16:00`, signal);
  const urteil = wetter.map((stunden) =>
    day_score(Float64Array.from(stunden.flatMap((v, i) => [60, 10 + i, v.gefuehlt, v.uv, v.boeen, v.regen, v.code]))),
  );
  // Kleine Unterschiede im Wetter sollen nicht entscheiden, sonst kommt immer dieselbe Gegend.
  const rang = moeglich.map((_, i) => i).sort((a, b) => Math.round(urteil[b] / 8) - Math.round(urteil[a] / 8) || a - b);

  const frueh = `${tag}T08:00`;
  const gleich = spaeter(ortszeit(Date.now()), 20);
  const ab = gleich > frueh ? gleich : frueh;
  let fehler: unknown;
  for (const i of rang.slice(0, GEFRAGT)) {
    const w = moeglich[i];
    const linie = linieVon(w);
    const [start, ziel] = [linie[0], linie.at(-1)!].map(([lon, lat]) => ({ lon, lat }));
    try {
      const inDerSchweiz = land !== "at";
      const [hinfahrten, sperrungen, plaetze] = await Promise.all([
        verbindungen(fahrplanland(start), heim.name, w.start!.name, ab, signal),
        inDerSchweiz ? sperrungenAn(linie, signal) : [],
        inDerSchweiz ? schiessplaetzeAn(linie, signal) : [],
      ]);
      const hin = hinfahrten.find((v) => v.minuten <= HINREISE);
      if (!hin || sperrungen.length || plaetze.some((p) => p.termine.some((t) => t.tag === tag && t.schiesst))) continue;
      const amZiel = fertigUm(w, hin);
      const sonneBis = ortszeit(sun_times(ziel.lon, ziel.lat, Date.parse(tag) / TAG)[1]);
      if (amZiel > sonneBis) continue;
      const [zurueck] = await verbindungen(fahrplanland(ziel), w.ziel!.name, heim.name, spaeter(amZiel, gehzeit(w.ziel!.meter)), signal);
      if (!zurueck) continue;

      const { orte } = await ladeOrte(land, "orte");
      const sehenswert = amWeg(w, orte.filter((o) => o.name && o.bild), 400).map((a) => a.ort);
      const drinnen = urteil[i] < UNGEMUETLICH ? museenBei(heim, orte) : [];
      return { tag, ab, w, ort: sehenswert.sort((a, b) => reiz(b) - reiz(a))[0], wetter: wetter[i], urteil: urteil[i], hin, zurueck, amZiel, sonneBis, drinnen };
    } catch (e) {
      if (signal.aborted) throw e;
      // Kennt der Fahrplan einen Halt nicht, ist die nächste Wanderung dran.
      console.warn("Vorschlag", w.id, e);
      fehler = e;
    }
  }
  if (fehler) throw fehler;
  throw new Nichts("Mit Fahrplan und Tageslicht geht heute keine der Wanderungen auf. Versuch es noch einmal oder nimm einen anderen Tag.");
}

/** Drei bekannte Museen im Umkreis von 40 km, jeden Tag andere */
function museenBei(heim: { lon: number; lat: number }, orte: Ort[]) {
  const museen = orte.filter((o) => o.art === "museum" && o.name && (o.wiki || o.bild));
  const meter = distances(Float64Array.from(museen.flatMap((o) => [o.lon, o.lat])), heim.lon, heim.lat);
  return museen
    .filter((_, i) => meter[i] < 40_000)
    .sort((a, b) => reiz(b) * los(b.id) - reiz(a) * los(a.id))
    .slice(0, 3);
}
