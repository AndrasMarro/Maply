import { spaeter } from "./fahrplan";

/** Wettercodes der WMO, jeder gilt bis zum nächsten */
const WETTER: [number, string][] = [
  [0, "klar"],
  [1, "sonnig"],
  [2, "teils bewölkt"],
  [3, "bewölkt"],
  [45, "Nebel"],
  [51, "Niesel"],
  [56, "Eisregen"],
  [61, "Regen"],
  [66, "Eisregen"],
  [71, "Schnee"],
  [80, "Schauer"],
  [85, "Schneeschauer"],
  [95, "Gewitter"],
];
export const himmel = (code: number) => WETTER.filter(([c]) => c <= code).at(-1)?.[1] ?? "–";
export const rund = (n: number) => (Number.isFinite(n) ? String(Math.round(n)).replace("-", "−") : "–");

export type Werte = { grad: number; gefuehlt: number; regen: number; boeen: number; uv: number; code: number };

/** Für jede Stelle das Wetter jeder vollen Stunde von `von` bis `bis`, in der Form JJJJ-MM-TTThh:00 */
export async function vorhersage(
  stellen: { lon: number; lat: number; hoehe: number }[],
  von: string,
  bis: string,
  signal: AbortSignal,
): Promise<Werte[][]> {
  const frage = new URLSearchParams({
    latitude: stellen.map((s) => s.lat.toFixed(3)).join(),
    longitude: stellen.map((s) => s.lon.toFixed(3)).join(),
    elevation: stellen.map((s) => s.hoehe).join(),
    hourly: "temperature_2m,apparent_temperature,precipitation,wind_gusts_10m,uv_index,weather_code",
    timezone: "Europe/Zurich",
    start_hour: von,
    end_hour: spaeter(bis, 60),
  });
  const antwort = await fetch(`https://api.open-meteo.com/v1/forecast?${frage}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (!antwort.ok) throw new Error(`Wetter: HTTP ${antwort.status}`);
  const daten = await antwort.json();
  const orte: { hourly: Record<string, (number | null)[]> }[] = Array.isArray(daten) ? daten : [daten];
  return orte.map(({ hourly: h }) =>
    h.temperature_2m.slice(0, -1).map((grad, i) => ({
      grad: grad ?? NaN,
      gefuehlt: h.apparent_temperature[i] ?? NaN,
      // Der Niederschlag gilt jeweils für die Stunde davor.
      regen: h.precipitation[i + 1] ?? NaN,
      boeen: h.wind_gusts_10m[i] ?? NaN,
      uv: h.uv_index[i] ?? NaN,
      code: h.weather_code[i] ?? NaN,
    })),
  );
}
