import { OSTGRENZE } from "./bund";
import { bridge, encode_line, even_heights, Terrain, tiles_along, to_lv95, tour_stats } from "./core/core";
import { dekodiere, type Punkt } from "./laden";

export type Stelle = { lon: number; lat: number };
export type Hoehen = { auf: number; ab: number; tief: number; hoch: number; /** In gleichen Abständen */ profil: number[] };
export type Masse = { meter: number; minuten: number; /** Fehlen ohne Höhendienst, dann gilt die Zeit im Flachen */ hoehen?: Hoehen };
export type Fussweg = Masse & {
  linie: Punkt[];
  /** Meter ab Start bei jeder Stelle, durch die der Weg führt */
  abschnitte: number[];
};

/** So viele Höhen hat ein Profil, gleich viele wie bei den Vorschlägen (`HOEHEN` in crates/data). */
export const STELLEN = 90;

const geholt = new Map<string, Promise<Fussweg>>();

/** Der Weg von Stelle zu Stelle, aus OpenStreetMap, mit Höhen von swisstopo oder Mapterhorn */
export function fusswegDurch(stellen: Stelle[]): Promise<Fussweg> {
  const schluessel = stellen.map((s) => `${s.lon},${s.lat}`).join(";");
  let weg = geholt.get(schluessel);
  if (!weg) {
    weg = hole(stellen);
    // Fehlen auch nur die Höhen, ist ein neuer Versuch besser als das Gemerkte.
    weg.then(
      (w) => w.hoehen || geholt.delete(schluessel),
      () => geholt.delete(schluessel),
    );
    geholt.set(schluessel, weg);
  }
  return weg;
}

type Route = { linie: Punkt[]; etappen: number[] };

async function hole(stellen: Stelle[]): Promise<Fussweg> {
  const { linie, etappen } = await osrm(stellen).catch((e) => {
    console.warn("Wegsuche, es übernimmt der zweite Dienst", e);
    return valhalla(stellen);
  });
  let meter = 0;
  const abschnitte = [0, ...etappen.map((m) => (meter += m))];
  if (meter < 1) throw new Error("Der Weg hat keine Länge");
  return { linie, abschnitte, ...(await vermesse(linie, meter)) };
}

async function osrm(stellen: Stelle[]): Promise<Route> {
  const pfad = stellen.map((s) => `${s.lon},${s.lat}`).join(";");
  const antwort = await fetch(
    `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${pfad}?overview=full&geometries=polyline`,
    { signal: AbortSignal.timeout(10_000) },
  );
  const { code, routes } = await antwort.json();
  if (code !== "Ok") throw new Error(`OSRM: ${code}`);
  return { linie: dekodiere(routes[0].geometry), etappen: routes[0].legs.map((l: { distance: number }) => l.distance) };
}

async function valhalla(stellen: Stelle[]): Promise<Route> {
  const antwort = await fetch("https://valhalla1.openstreetmap.de/route", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      locations: stellen.map(({ lon, lat }) => ({ lon, lat })),
      costing: "pedestrian",
      // Ohne Angabe meidet der Dienst alles über T1.
      costing_options: { pedestrian: { max_hiking_difficulty: 4, use_ferry: 0 } },
      directions_type: "none",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!antwort.ok) throw new Error(`Valhalla: HTTP ${antwort.status}`);
  const { trip } = (await antwort.json()) as { trip: { legs: { shape: string; summary: { length: number } }[] } };
  return {
    linie: trip.legs.flatMap((l) => dekodiere(l.shape, 6)),
    etappen: trip.legs.map((l) => l.summary.length * 1000),
  };
}

type Profil = { dist: Float64Array; hoehen: Float64Array };

/**
 * Misst eine Linie. `ersatz` gilt, wenn es dort keine Höhen gibt. `luecken` sind Anfang und Ende der
 * Stücke in Metern, auf denen die Linie nicht dem Weg folgt.
 */
export async function vermesse(linie: Punkt[], meter: number, ersatz?: Profil, luecken: Float64Array = new Float64Array()): Promise<Masse> {
  const profil = await hoehenprofil(linie)
    .catch((e) => {
      console.warn("Höhenprofil, es übernimmt Mapterhorn", e);
      return gelaendeprofil(linie);
    })
    .catch((e) => {
      console.error("Höhenprofil", e);
      return ersatz;
    });
  if (!profil) {
    const s = tour_stats(Float64Array.of(0, meter), Float64Array.of(0, 0));
    const flach = { meter, minuten: s.minutes };
    s.free();
    return flach;
  }
  const { dist } = profil;
  // Die vereinfachte Linie ist etwas kürzer als die gemessene Strecke.
  const hoehen = bridge(dist, profil.hoehen, luecken.map((m) => (m / meter) * dist.at(-1)!));
  const s = tour_stats(dist, hoehen);
  const masse = {
    meter: s.distance_m,
    minuten: s.minutes,
    hoehen: {
      auf: Math.round(s.ascent_m),
      ab: Math.round(s.descent_m),
      tief: Math.round(hoehen.reduce((a, b) => Math.min(a, b))),
      hoch: Math.round(hoehen.reduce((a, b) => Math.max(a, b))),
      profil: Array.from(even_heights(dist, hoehen, STELLEN), Math.round),
    },
  };
  s.free();
  return masse;
}

/** Bei dieser Stufe misst ein Pixel rund 13 m. Das Datenprogramm rechnet gleich (crates/data/src/oesterreich.rs). */
const STUFE = 12;
const PIXEL = 512;
/** Reicht für gut 300 km am Stück. */
const HOECHSTENS = 80;

/** Höhen aus den Geländekacheln von Mapterhorn, für alles ausserhalb der Schweiz */
async function gelaendeprofil(linie: Punkt[]): Promise<Profil> {
  const lonlat = Float64Array.from(linie.flat());
  const zahlen = tiles_along(lonlat, STUFE, STUFE, 30);
  if (zahlen.length > 3 * HOECHSTENS) throw new Error("Zu lang für ein Höhenprofil");
  const kacheln = await Promise.all(
    Array.from({ length: zahlen.length / 3 }, async (_, i) => {
      const [x, y] = [zahlen[3 * i + 1], zahlen[3 * i + 2]];
      const antwort = await fetch(`https://tiles.mapterhorn.com/${STUFE}/${x}/${y}.webp`, { signal: AbortSignal.timeout(15_000) });
      if (!antwort.ok) throw new Error(`Gelände: HTTP ${antwort.status}`);
      // Die Farben sind Zahlen, der Browser darf sie nicht anpassen.
      const bild = await createImageBitmap(await antwort.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      const flaeche = new OffscreenCanvas(PIXEL, PIXEL).getContext("2d", { willReadFrequently: true })!;
      flaeche.drawImage(bild, 0, 0);
      return { x, y, rgba: new Uint8Array(flaeche.getImageData(0, 0, PIXEL, PIXEL).data.buffer) };
    }),
  );
  const gelaende = new Terrain(STUFE, PIXEL);
  for (const { x, y, rgba } of kacheln) gelaende.add(x, y, rgba);
  const p = gelaende.profile(lonlat, 300);
  gelaende.free();
  if (!p.length) throw new Error("Keine Höhen für diese Gegend");
  return { dist: p.filter((_, i) => i % 2 === 0), hoehen: p.filter((_, i) => i % 2 === 1) };
}

async function hoehenprofil(linie: Punkt[]): Promise<Profil> {
  if (linie.some(([lon]) => lon > OSTGRENZE)) return gelaendeprofil(linie);
  const schlank = dekodiere(encode_line(Float64Array.from(linie.flat()), 4));
  const lv95 = to_lv95(Float64Array.from(schlank.flat()));
  const geom = {
    type: "LineString",
    coordinates: schlank.map((_, i) => [Math.round(lv95[2 * i]), Math.round(lv95[2 * i + 1])]),
  };
  const antwort = await fetch("https://api3.geo.admin.ch/rest/services/profile.json?sr=2056&nb_points=300", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(geom),
    signal: AbortSignal.timeout(12_000),
  });
  if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
  const stellen: { dist: number; alts: { COMB: number | null } }[] = await antwort.json();
  // Ausserhalb des Geländemodells fehlen Höhen oder stehen auf null.
  if (stellen.length < 2 || stellen.some((s) => !s.alts.COMB)) throw new Error("Keine Höhen für diese Gegend");
  return { dist: Float64Array.from(stellen, (s) => s.dist), hoehen: Float64Array.from(stellen, (s) => s.alts.COMB!) };
}
