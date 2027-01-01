import { gemeindeBei, kantoneAn, wegkategorie } from "./bund";
import { clean_track, encode_line, even_heights, read_gpx, write_gpx } from "./core/core";
import { type Hoehen, type Masse, type Stelle, STELLEN, vermesse } from "./fussweg";
import { APP, WEBSEITE } from "./geraet";
import { landVon } from "./kantone";
import { luftlinie } from "./kern";
import { dekodiere, type Punkt } from "./laden";
import { alsDatum, ladeHerunter, useSpeicher } from "./speicher";
import { liesTour, packe } from "./teilen";
import { linieVon, titel, type Wanderung } from "./wanderungen";

export type Wegpunkt = Stelle & { name?: string };

/** Was eine Tour mit Zeiten zusätzlich weiss */
export type Aufnahme = {
  /** Start in Millisekunden seit 1970 */
  beginn: number;
  /** Sekunden ab Start an denselben Stellen wie `profil`, Pausen inbegriffen */
  zeit: number[];
  /** Sekunden ohne Pausen */
  bewegt: number;
  /** Meter ohne GPS-Signal */
  luecke: number;
  /** Verbrauchter Akku in Prozentpunkten */
  akku?: number;
};

/**
 * Eine eigene Tour: geplant, aufgenommen oder aus einer GPX-Datei. Nur geplante haben Wegpunkte und lassen
 * sich ändern.
 */
export type Tour = {
  w: Wanderung;
  punkte?: Wegpunkt[];
  aufnahme?: Aufnahme;
  /** Zeitstempel für die Reihenfolge */
  stand: number;
};

/** Minuten vom Start bis ans Ziel, mit Pausen */
export const unterwegs = (a: Aufnahme) => Math.round(a.zeit.at(-1)! / 60);

const zahlen = (...werte: unknown[]) => werte.every((z) => typeof z === "number" && Number.isFinite(z));
const texte = (...werte: unknown[]) => werte.every((t) => typeof t === "string");
export const istWegpunkt = (p: Wegpunkt) => zahlen(p?.lon, p?.lat) && (p.name === undefined || texte(p.name));

function gueltig({ w, punkte, aufnahme: a, stand }: Tour) {
  return (
    Boolean(w) &&
    texte(w.id, w.route, w.von, w.nach, w.linie) &&
    (w.name === undefined || texte(w.name)) &&
    zahlen(stand, w.meter, w.auf, w.ab, w.minuten, w.tief, w.hoch) &&
    Array.isArray(w.kantone) &&
    texte(...w.kantone) &&
    Array.isArray(w.profil) &&
    w.profil.length > 1 &&
    zahlen(...w.profil) &&
    (!punkte || (Array.isArray(punkte) && punkte.every(istWegpunkt))) &&
    (!a || (zahlen(a.beginn, a.bewegt, a.luecke) && a.zeit?.length === w.profil.length && zahlen(...a.zeit)))
  );
}

export const useTouren = () => useSpeicher<Tour>("maply.touren", gueltig);
export type Touren = ReturnType<typeof useTouren>;

const neueKennung = () => `eigen-${Date.now().toString(36)}`;
const stelle = ([lon, lat]: Punkt): Stelle => ({ lon, lat });

type Entwurf = { id?: string; name: string; route: string; linie: Punkt[]; masse: Masse & { hoehen: Hoehen }; punkte?: Wegpunkt[] };

/** Ergänzt Ortsnamen, Kantone und Wegkategorie. Fällt ein Dienst aus, fehlt nur diese Angabe. */
export async function baueTour({ id = neueKennung(), name, route, linie, masse, punkte }: Entwurf): Promise<Tour> {
  const signal = AbortSignal.timeout(15_000);
  const [anfang, ende] = [linie[0], linie.at(-1)!];
  const versuche = <T>(was: string, frage: Promise<T>) =>
    frage.catch((e) => {
      console.error(was, e);
      return undefined;
    });
  const start = await versuche("Gemeinde", gemeindeBei(anfang, signal));
  // Für Österreich gibt es keine amtliche Wegkarte.
  const schweiz = landVon(start?.kanton) !== "at";
  const [ziel, kantone, kategorie] = await Promise.all([
    versuche("Gemeinde", gemeindeBei(ende, signal)),
    versuche("Kantone", schweiz ? kantoneAn(linie, signal) : Promise.resolve([])),
    schweiz ? versuche("Wegkategorie", wegkategorie(linie, signal)) : undefined,
  ]);
  const von = punkte?.[0].name ?? start?.name ?? "Start";
  const nach = punkte?.at(-1)!.name ?? ziel?.name ?? "Ziel";
  const rund = luftlinie(stelle(anfang), stelle(ende)) < 150;
  const { meter, minuten, hoehen } = masse;
  return {
    punkte,
    stand: Date.now(),
    w: {
      id,
      name: name.trim() || (rund ? `Rundweg ab ${von}` : `${von} – ${nach}`),
      route,
      von,
      nach: rund ? von : nach,
      meter: Math.round(meter),
      minuten,
      ...hoehen,
      schwer: kategorie?.stufe,
      amtlich: Boolean(kategorie?.stufe),
      markiert: kategorie?.anteil,
      // Wie unterwegs: zuerst der Kanton, in dem es losgeht
      // ponytail: Ein Bundesland, das man nur zwischendurch streift, fehlt.
      kantone: [...new Set([start?.kanton, ...(kantone ?? []), ziel?.kanton])].filter((k): k is string => landVon(k) !== undefined),
      linie: encode_line(Float64Array.from(linie.flat()), 4),
    },
  };
}

const GROESSTE = 20_000_000;

/** Fehler mit einer Meldung, die man so anzeigen kann */
export class Lesefehler extends Error {}

export async function liesGpx(datei: File): Promise<Tour> {
  if (datei.size > GROESSTE) throw new Lesefehler("Diese Datei ist grösser als 20 MB.");
  let spur: ReturnType<typeof read_gpx>;
  const route = "Aus einer GPX-Datei";
  try {
    spur = read_gpx(await datei.text());
  } catch (e) {
    throw new Lesefehler(e instanceof Error ? e.message : String(e));
  }
  const { lonlat, dist, times, heights } = spur;
  const name = spur.name || datei.name.replace(/\.gpx$/i, "");
  const meter = dist[dist.length - 1];
  // Geplante Routen tragen manchmal auch Zeiten, dann aber oft überall dieselbe.
  if (times.length && times[times.length - 1] - times[0] > meter / 10) {
    spur.free();
    const punkte = new Float64Array(times.length * 5);
    times.forEach((t, i) => punkte.set([t, lonlat[2 * i], lonlat[2 * i + 1], 5, heights[i] ?? Number.NaN], i * 5));
    return werteAus(punkte, { name, route });
  }
  // Gleichmässig verteilt glättet sich das Zittern der GPS-Höhen.
  const hoehen = spur.even(200);
  spur.free();
  const linie = dekodiere(encode_line(lonlat, 4));
  const ersatz = hoehen.length ? { dist: hoehen.map((_, i) => (i / 199) * meter), hoehen } : undefined;
  const { hoehen: gemessen, ...rest } = await vermesse(linie, meter, ersatz);
  if (!gemessen) throw new Lesefehler("Für diese Strecke liessen sich keine Höhen laden. Versuch es später noch einmal.");
  return baueTour({ name, route, linie, masse: { ...rest, hoehen: gemessen } });
}

/** Macht aus rohen GPS-Punkten, wie `clean_track` sie liest, eine Tour mit Zeiten. */
export async function werteAus(punkte: Float64Array, { name = "", route = "", akku }: { name?: string; route?: string; akku?: number }) {
  const spur = clean_track(punkte);
  const { start, lonlat, dist, seconds, heights, moving_s, gap_m, gaps } = spur;
  spur.free();
  const meter = dist.at(-1) ?? 0;
  if (meter < 50) throw new Lesefehler("Das ist zu kurz für eine Tour. Es sind weniger als 50 m aufgezeichnet.");
  const linie = dekodiere(encode_line(lonlat, 4));
  // Ohne Internet fehlten der Tour für immer Ortsnamen, Kantone und die genauen Höhen.
  await gemeindeBei(linie[0], AbortSignal.timeout(10_000)).catch((e) => {
    console.error("Auswerten", e);
    throw new Lesefehler("Zum Auswerten braucht Maply kurz Internet. Versuch es noch einmal, sobald du Empfang hast.");
  });
  const { hoehen, ...rest } = await vermesse(linie, meter, heights.length ? { dist, hoehen: heights } : undefined, gaps);
  if (!hoehen) throw new Lesefehler("Die Höhen für diese Strecke fehlen gerade. Versuch es später noch einmal.");
  const beginn = Math.round(start * 1000);
  const tour = await baueTour({
    name,
    route: route || `Aufgenommen am ${alsDatum(new Date(beginn).toLocaleDateString("sv"))}`,
    linie,
    masse: { ...rest, hoehen },
  });
  const aufnahme: Aufnahme = {
    beginn,
    zeit: Array.from(even_heights(dist, seconds, STELLEN), Math.round),
    bewegt: Math.round(moving_s),
    luecke: Math.round(gap_m),
    akku,
  };
  return { ...tour, aufnahme };
}

/** Länger schneiden manche Nachrichten-Apps einen Link ab. */
const LANGER_LINK = 3000;

/** Ein Link, der genau diese Wanderung öffnet. Eigene Touren stecken ganz im Link, deshalb braucht es kein Konto. */
export async function linkZu(w: Wanderung, eigene?: Tour) {
  const seite = APP ? WEBSEITE : location.origin + import.meta.env.BASE_URL;
  if (!eigene) return `${seite}#${new URLSearchParams({ wanderung: w.id, kanton: w.kantone[0] ?? "" })}`;
  const linie = Float64Array.from(linieVon(w).flat());
  let link = "";
  // Bei sehr langen Touren wird die Linie im Link gröber.
  for (const genau of [4, 15, 50, 150]) {
    link = `${seite}#tour=${await packe(eigene, encode_line(linie, genau))}`;
    if (link.length < LANGER_LINK) break;
  }
  return link;
}

/** Die Tour aus einem Link von `linkZu`, oder nichts, wenn er kaputt ist */
export const ausLink = (gepackt: string) => liesTour(gepackt, dekodiere, neueKennung());

/** Lädt die Tour als GPX-Datei herunter, zum Beispiel für die Uhr oder die swisstopo-App. */
export function speichereGpx(w: Wanderung, a?: Aufnahme) {
  const zeiten = Float64Array.from(a?.zeit ?? [], (s) => a!.beginn / 1000 + s);
  const gpx = write_gpx(titel(w), Float64Array.from(linieVon(w).flat()), Float64Array.from(w.profil), zeiten);
  ladeHerunter(gpx, "application/gpx+xml", `${titel(w).replace(/[^\p{L}\p{N}–-]+/gu, " ").trim() || "Tour"}.gpx`);
}
