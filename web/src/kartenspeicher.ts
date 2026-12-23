import { tiles_along } from "./core/core";
import { type Grundkarte, kachelAdresse } from "./ebenen";
import type { Punkt } from "./laden";
import { heute } from "./speicher";

/** Von der Übersicht bis zu der Stufe, auf der man Wege und Häuser erkennt */
const VON = 10;
const BIS = 17;
/** Der Bund nennt keine Zahl, verlangt aber faire Nutzung. basemap.at setzt keine Grenze. So viele lädt auch, wer die Karte eine Weile verschiebt. */
const HOECHSTENS = 1000;
const RAND_M = 500;
const INFO = "info";

/** Jede Tour hat ihren eigenen Speicher. Im Browser sucht der Service Worker (public/sw.js) in allen, in der App `kachel`. */
const name = (tour: string) => `maply-karte-${tour}`;

export type Gespeichert = { karte: Grundkarte; stand: string; bytes: number };

/** Adressen aller Kacheln in einem Streifen um die Linie. Lange Touren bekommen eine Stufe weniger. */
export function kachelnUm(linie: Punkt[], karte: Grundkarte): string[] {
  const lonlat = Float64Array.from(linie.flat());
  let zahlen = new Uint32Array();
  for (let bis = BIS; bis > VON; bis--) {
    zahlen = tiles_along(lonlat, VON, bis, RAND_M) as Uint32Array<ArrayBuffer>;
    if (zahlen.length / 3 <= HOECHSTENS) break;
  }
  return Array.from({ length: zahlen.length / 3 }, (_, i) =>
    kachelAdresse(karte, zahlen[3 * i], zahlen[3 * i + 1], zahlen[3 * i + 2]),
  );
}

export async function gespeicherteKarte(tour: string): Promise<Gespeichert | undefined> {
  if (!(await caches.has(name(tour)))) return undefined;
  const info = await (await caches.open(name(tour))).match(INFO);
  return info?.json();
}

export const vergissKarte = (tour: string) => ("caches" in window ? caches.delete(name(tour)) : Promise.resolve(false));

/** Holt die Kacheln und legt sie auf dem Gerät ab. Bricht etwas ab, bleibt höchstens die frühere Karte. */
export async function speichereKarte(
  tour: string,
  karte: Grundkarte,
  adressen: string[],
  signal: AbortSignal,
  onAnteil: (anteil: number) => void,
): Promise<Gespeichert> {
  const vorher = await gespeicherteKarte(tour);
  const speicher = await caches.open(name(tour));
  const halt = new AbortController();
  const offen = adressen.values();
  let fertig = 0;
  let bytes = 0;
  const hole = async () => {
    for (const adresse of offen) {
      const antwort = await fetch(adresse, {
        // Beim Erneuern am eigenen Speicher vorbei
        cache: vorher ? "reload" : "default",
        signal: AbortSignal.any([signal, halt.signal]),
      });
      // Jenseits der Grenze gibt es nicht überall Kacheln.
      if (!antwort.ok && ![400, 404].includes(antwort.status)) throw new Error(`Kachel: HTTP ${antwort.status}`);
      if (antwort.ok) {
        const bild = await antwort.blob();
        bytes += bild.size;
        await speicher.put(
          adresse,
          new Response(bild, { headers: { "Content-Type": bild.type, "X-Gespeichert": String(Date.now()) } }),
        );
      }
      onAnteil(++fertig / adressen.length);
    }
  };
  try {
    await Promise.all(Array.from({ length: 6 }, hole));
    const info: Gespeichert = { karte, stand: heute(), bytes };
    await speicher.put(INFO, Response.json(info));
    navigator.storage?.persist?.().catch(() => {});
    return info;
  } catch (e) {
    halt.abort();
    if (!vorher) await vergissKarte(tour);
    throw e;
  }
}

const KARTEN = ["https://wmts.geo.admin.ch/", "https://mapsneu.wien.gv.at/"];
/** In der App läuft kein Service Worker. MapLibre fragt darum über diese Adresse bei `kachel` nach. */
export const APPKARTEN = "maply-kachel://";
export const ueberDenSpeicher = (url: string) => ({ url: KARTEN.some((k) => url.startsWith(k)) ? url.replace("https://", APPKARTEN) : url });

/** Eine Kachel aus einer der gespeicherten Karten, sonst aus dem Netz. Wie in public/sw.js, nur ohne Erneuern. */
export async function kachel({ url }: { url: string }, halt: AbortController) {
  const adresse = url.replace(APPKARTEN, "https://");
  const antwort = (await caches.match(adresse, { ignoreVary: true })) ?? (await fetch(adresse, { signal: halt.signal }));
  if (!antwort.ok) throw Object.assign(new Error(`Kachel: HTTP ${antwort.status}`), { status: antwort.status });
  return { data: await antwort.arrayBuffer() };
}
