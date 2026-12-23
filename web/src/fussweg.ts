import { to_lv95, tour_stats } from "./core/core";
import { dekodiere, type Punkt } from "./laden";
import type { Ort } from "./orte";

export type Fussweg = { linie: Punkt[]; meter: number; minuten: number; /** Fehlt ohne Höhendienst */ auf?: number };

const geholt = new Map<string, Promise<Fussweg>>();

/** Der Weg von Ort zu Ort, aus OpenStreetMap, mit Höhen von swisstopo. Zwei Abfragen pro Tag eines Ausflugs. */
export function fusswegDurch(orte: Ort[]): Promise<Fussweg> {
  const stellen = orte.map((o) => `${o.lon},${o.lat}`).join(";");
  let weg = geholt.get(stellen);
  if (!weg) {
    weg = hole(stellen);
    weg.catch(() => geholt.delete(stellen));
    geholt.set(stellen, weg);
  }
  return weg;
}

async function hole(stellen: string): Promise<Fussweg> {
  const antwort = await fetch(
    `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${stellen}?overview=full&geometries=polyline`,
    { signal: AbortSignal.timeout(12_000) },
  );
  const { code, routes } = await antwort.json();
  if (code !== "Ok") throw new Error(`Fussweg: ${code}`);
  const linie = dekodiere(routes[0].geometry);
  const hoehen = await hoehenprofil(linie).catch((e): Hoehe[] => {
    console.error("Höhenprofil", e);
    return [];
  });
  // Ohne Höhen rechnet die Formel wie im Flachen.
  const ohne = hoehen.length === 0;
  const s = tour_stats(
    ohne ? Float64Array.of(0, routes[0].distance) : Float64Array.from(hoehen, (p) => p.dist),
    ohne ? Float64Array.of(0, 0) : Float64Array.from(hoehen, (p) => p.alts.COMB),
  );
  const weg = { linie, meter: s.distance_m, minuten: s.minutes, auf: ohne ? undefined : Math.round(s.ascent_m) };
  s.free();
  return weg;
}

type Hoehe = { dist: number; alts: { COMB: number } };

async function hoehenprofil(linie: Punkt[]): Promise<Hoehe[]> {
  const lv95 = to_lv95(Float64Array.from(linie.flat()));
  const geom = {
    type: "LineString",
    coordinates: linie.map((_, i) => [Math.round(lv95[2 * i]), Math.round(lv95[2 * i + 1])]),
  };
  const antwort = await fetch("https://api3.geo.admin.ch/rest/services/profile.json?sr=2056&nb_points=200", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(geom),
    signal: AbortSignal.timeout(12_000),
  });
  if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
  return antwort.json();
}
