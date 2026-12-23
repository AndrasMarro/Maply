import type { ExpressionSpecification, LayerSpecification } from "maplibre-gl";
import { useEffect, useState } from "react";
import { ladeDatei } from "./laden";
import { LAND } from "./land";
import { meter } from "./linie";

type Typ = "u" | "s" | "tram" | "wlb";
export type Halt = { name: string; lon: number; lat: number; typ: Typ; linien: string[] };
export type Netz = { linien: { name: string; typ: Typ; linie: string }[]; haltestellen: Halt[] };

export const STADT_WIEN = '<a href="https://data.wien.gv.at/" target="_blank" rel="noopener">Stadt Wien – data.wien.gv.at</a>';

/** U-Bahn, S-Bahn und Strassenbahn in Wien */
export function ladeNetz(): Promise<Netz> {
  return LAND === "at" ? ladeDatei<Netz>("netz") : Promise.resolve({ linien: [], haltestellen: [] });
}

export function useNetz() {
  const [netz, setNetz] = useState<Netz>();
  useEffect(() => {
    ladeNetz().then(setNetz, (e) => console.error("Liniennetz", e));
  }, []);
  return netz;
}

const FARBEN: Record<string, string> = { U1: "#e3000f", U2: "#a862a4", U3: "#d96b00", U4: "#00843a", U5: "#00808b", U6: "#9d6830" };
export const linienfarbe = (name: string) =>
  FARBEN[name] ?? (name.startsWith("S") ? "#0071b9" : name === "WLB" ? "#0b4a94" : /[AB]$/.test(name) ? "#3f5a75" : "#a3293d");

export const HALTENAME: Record<Typ, string> = {
  u: "U-Bahn-Station",
  s: "S-Bahn-Station",
  tram: "Strassenbahn-Haltestelle",
  wlb: "Haltestelle der Badner Bahn",
};

/** Die nächste Station der U-Bahn, höchstens eine Viertelstunde zu Fuss */
export function naechsteUbahn(netz: Netz | undefined, ort: { lon: number; lat: number }) {
  const [naechste] = (netz?.haltestellen ?? [])
    .filter((h) => h.typ === "u")
    .map((halt) => ({ halt, meter: meter([halt.lon, halt.lat], [ort.lon, ort.lat]) }))
    .sort((a, b) => a.meter - b.meter);
  return naechste?.meter < 1200 ? naechste : undefined;
}

const breite = (weit: number, nah: number) => ["interpolate", ["linear"], ["zoom"], 10, weit, 15, nah] as ExpressionSpecification;
const IST_U = ["==", ["get", "typ"], "u"] as never;
const NICHT_U = ["!=", ["get", "typ"], "u"] as never;
/** Strassenbahnen erst aus der Nähe, sonst ist die Stadt voller Striche. */
const OHNE_TRAM_WEITER_WEG = ["step", ["zoom"], ["case", ["==", ["get", "typ"], "tram"], 0, 0.9], 12.5, 0.9] as ExpressionSpecification;
const RUND = { "line-cap": "round" as const, "line-join": "round" as const, visibility: "none" as const };

const halte = (id: string, filter: never, minzoom: number, radius: ExpressionSpecification): LayerSpecification => ({
  id,
  type: "circle",
  source: "netz-halte",
  filter,
  minzoom,
  layout: { visibility: "none" },
  paint: { "circle-radius": radius, "circle-color": "#fff", "circle-stroke-color": "#1b241f", "circle-stroke-width": breite(1.5, 2.5) },
});
const namen = (id: string, filter: never, minzoom: number, schrift: string[]): LayerSpecification => ({
  id,
  type: "symbol",
  source: "netz-halte",
  filter,
  minzoom,
  layout: {
    visibility: "none",
    "text-field": ["get", "name"],
    "text-font": schrift,
    "text-size": 13,
    "text-variable-anchor": ["left", "right", "top", "bottom"],
    "text-radial-offset": 0.8,
    "text-max-width": 9,
  },
  paint: { "text-color": "#1b241f", "text-halo-color": "#fff", "text-halo-width": 2 },
});

/** Eine Ebene im Menü besteht auf der Karte aus mehreren. */
export const NETZEBENEN = (schrift: string[]): Record<"bahnen" | "ubahn", LayerSpecification[]> => ({
  bahnen: [
    {
      id: "bahnen-linien",
      type: "line",
      source: "netz-linien",
      filter: NICHT_U,
      minzoom: 10,
      layout: RUND,
      paint: { "line-color": ["get", "farbe"], "line-width": breite(1.5, 3.5), "line-opacity": OHNE_TRAM_WEITER_WEG },
    },
    halte("bahnen-halte", NICHT_U, 13.5, breite(2, 4.5)),
    namen("bahnen-namen", NICHT_U, 15, schrift),
  ],
  ubahn: [
    { id: "ubahn-rand", type: "line", source: "netz-linien", filter: IST_U, minzoom: 9, layout: RUND, paint: { "line-color": "#fff", "line-width": breite(4, 10) } },
    { id: "ubahn-linien", type: "line", source: "netz-linien", filter: IST_U, minzoom: 9, layout: RUND, paint: { "line-color": ["get", "farbe"], "line-width": breite(2.5, 6.5) } },
    halte("ubahn-halte", IST_U, 11.5, breite(2.5, 7)),
    namen("ubahn-namen", IST_U, 12.5, schrift),
  ],
});
