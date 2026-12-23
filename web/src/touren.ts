import { gemeindeBei, kantoneAn, wegkategorie } from "./bund";
import { encode_line, read_gpx, write_gpx } from "./core/core";
import { type Hoehen, type Masse, type Stelle, vermesse } from "./fussweg";
import { KANTONE } from "./kantone";
import { luftlinie } from "./kern";
import { dekodiere, type Punkt } from "./laden";
import { useSpeicher } from "./speicher";
import { linieVon, titel, type Wanderung } from "./wanderungen";

export type Wegpunkt = Stelle & { name?: string };

/** Eine eigene Tour, geplant oder aus einer GPX-Datei. Nur geplante haben Wegpunkte und lassen sich ändern. */
export type Tour = { w: Wanderung; punkte?: Wegpunkt[]; /** Zeitstempel für die Reihenfolge */ stand: number };

const zahlen = (...werte: unknown[]) => werte.every((z) => typeof z === "number" && Number.isFinite(z));
const texte = (...werte: unknown[]) => werte.every((t) => typeof t === "string");
export const istWegpunkt = (p: Wegpunkt) => zahlen(p?.lon, p?.lat) && (p.name === undefined || texte(p.name));

function gueltig({ w, punkte, stand }: Tour) {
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
    (!punkte || (Array.isArray(punkte) && punkte.every(istWegpunkt)))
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
  const [start, ziel, kantone, kategorie] = await Promise.all([
    versuche("Gemeinde", gemeindeBei(anfang, signal)),
    versuche("Gemeinde", gemeindeBei(ende, signal)),
    versuche("Kantone", kantoneAn(linie, signal)),
    versuche("Wegkategorie", wegkategorie(linie, signal)),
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
      kantone: [...new Set([start?.kanton, ...(kantone ?? [])])].filter((k): k is string => k !== undefined && k in KANTONE),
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
  try {
    spur = read_gpx(await datei.text());
  } catch (e) {
    throw new Lesefehler(e instanceof Error ? e.message : String(e));
  }
  const { name, lonlat, dist } = spur;
  const meter = dist[dist.length - 1];
  // Gleichmässig verteilt glättet sich das Zittern der GPS-Höhen.
  const hoehen = spur.even(200);
  spur.free();
  const linie = dekodiere(encode_line(lonlat, 4));
  const ersatz = hoehen.length ? { dist: hoehen.map((_, i) => (i / 199) * meter), hoehen } : undefined;
  const { hoehen: gemessen, ...rest } = await vermesse(linie, meter, ersatz);
  if (!gemessen) throw new Lesefehler("Für diese Strecke liessen sich keine Höhen laden. Ausserhalb der Schweiz müssen sie in der Datei stehen.");
  return baueTour({
    name: name || datei.name.replace(/\.gpx$/i, ""),
    route: "Aus einer GPX-Datei",
    linie,
    masse: { ...rest, hoehen: gemessen },
  });
}

/** Lädt die Tour als GPX-Datei herunter, zum Beispiel für die Uhr oder die swisstopo-App. */
export function speichereGpx(w: Wanderung) {
  const gpx = write_gpx(titel(w), Float64Array.from(linieVon(w).flat()), Float64Array.from(w.profil));
  const adresse = URL.createObjectURL(new Blob([gpx], { type: "application/gpx+xml" }));
  const link = document.createElement("a");
  link.href = adresse;
  link.download = `${titel(w).replace(/[^\p{L}\p{N}–-]+/gu, " ").trim() || "Tour"}.gpx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
}
