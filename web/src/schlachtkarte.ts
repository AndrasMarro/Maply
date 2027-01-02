import type { LayerSpecification, Map as MapLibre } from "maplibre-gl";
import { UNTERSTE_EBENE } from "./ebenen";
import { BODENKACHELN, GELAENDE } from "./gelaende";

/** Eine Karte wie von Hand auf altes Papier gezeichnet, ohne Strassen, Bahnen und Häuser von heute */

const WALD = ["in", ["get", "subclass"], ["literal", ["forest", "wood", "scrub", "woody_plant", "loose_forest"]]] as never;
const istKlasse = (...klassen: string[]) => ["in", ["get", "class"], ["literal", klassen]] as never;
const NAME = ["coalesce", ["get", "name:de"], ["get", "name:latin"], ["get", "name"]] as never;
/** Aus dem ersten Namen liest die Karte nur «kursiv», die Schrift selbst kommt von einem der anderen. */
const SCHRIFT = ["Alt Italic", "Palatino Linotype", "Palatino", "Georgia", "serif"];
const RUND = { "line-cap": "round" as const, "line-join": "round" as const };
const breite = (duenn: number, dick: number) =>
  ["interpolate", ["exponential", 1.6], ["zoom"], 8, duenn, 12, duenn * 2.4, 16, dick] as never;

const EBENEN: LayerSpecification[] = [
  { id: "alt-grund", type: "background", paint: { "background-color": "#ead9b0" } },
  { id: "alt-papier", type: "background", paint: { "background-pattern": "alt-papier" } },
  {
    id: "alt-wald",
    type: "fill",
    source: "alt-boden",
    "source-layer": "landcover",
    filter: WALD,
    paint: { "fill-color": "#b9b27c", "fill-opacity": 0.42, "fill-antialias": false },
  },
  {
    id: "alt-baeume",
    type: "fill",
    source: "alt-boden",
    "source-layer": "landcover",
    minzoom: 9.5,
    filter: WALD,
    paint: { "fill-pattern": "alt-baeume", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9.5, 0, 11, 0.8] },
  },
  {
    id: "alt-eis",
    type: "fill",
    source: "alt-boden",
    "source-layer": "landcover",
    filter: ["==", ["get", "subclass"], "glacier"],
    paint: { "fill-color": "#f3ecda" },
  },
  {
    id: "alt-schatten",
    type: "hillshade",
    source: "alt-gelaende",
    paint: {
      "hillshade-exaggeration": 0.62,
      "hillshade-shadow-color": "#5d4022",
      "hillshade-highlight-color": "#fdf6de",
      "hillshade-accent-color": "#7a5a34",
    },
  },
  { id: "alt-ufer", type: "line", source: "alt-boden", "source-layer": "water", layout: RUND, paint: { "line-color": "#5d6f68", "line-width": 2.6 } },
  { id: "alt-wasser", type: "fill", source: "alt-boden", "source-layer": "water", paint: { "fill-color": "#b3c4b6" } },
  { id: "alt-wellen", type: "fill", source: "alt-boden", "source-layer": "water", paint: { "fill-pattern": "alt-wellen", "fill-opacity": 0.55 } },
  {
    id: "alt-bach",
    type: "line",
    source: "alt-boden",
    "source-layer": "waterway",
    filter: istKlasse("river", "stream"),
    layout: RUND,
    paint: { "line-color": "#6f857d", "line-width": breite(0.5, 4) },
  },
];
const NAMEN: LayerSpecification[] = [
  {
    id: "alt-gipfel",
    type: "symbol",
    source: "alt-boden",
    "source-layer": "mountain_peak",
    minzoom: 10,
    filter: ["<=", ["get", "rank"], 1],
    layout: { "text-field": ["concat", "▲ ", NAME], "text-font": SCHRIFT, "text-size": 12, "text-max-width": 9 },
    paint: { "text-color": "#5b3d1e", "text-halo-color": "#efe2bf", "text-halo-width": 1.4 },
  },
  {
    id: "alt-ort",
    type: "symbol",
    source: "alt-boden",
    "source-layer": "place",
    filter: [
      "step", ["zoom"], istKlasse("city"),
      8, istKlasse("city", "town"),
      10.5, istKlasse("city", "town", "village"),
      12, istKlasse("city", "town", "village", "suburb"),
    ],
    layout: {
      "text-field": NAME,
      "text-font": SCHRIFT,
      "text-size": ["match", ["get", "class"], "city", 21, "town", 16, 13.5],
      "text-max-width": 8,
      "text-letter-spacing": 0.04,
      "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
    },
    paint: { "text-color": "#3a2a17", "text-halo-color": "#efe2bf", "text-halo-width": 1.6 },
  },
];

/** Ein Kachelmuster aus einer kleinen Zeichnung, doppelt so fein wie der Bildschirm */
function muster(gross: number, male: (s: CanvasRenderingContext2D) => void) {
  const k = document.createElement("canvas");
  k.width = k.height = gross * 2;
  const s = k.getContext("2d")!;
  s.scale(2, 2);
  male(s);
  return s.getImageData(0, 0, gross * 2, gross * 2);
}

const BILDER: Record<string, () => ImageData> = {
  /** Fasern und Stockflecken */
  "alt-papier": () =>
    muster(128, (s) => {
      let n = 7;
      const zufall = () => (n = (n * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 900; i++) {
        s.fillStyle = zufall() < 0.5 ? "rgb(120 86 40 / 0.07)" : "rgb(255 250 228 / 0.13)";
        s.fillRect(zufall() * 126, zufall() * 126, 0.6 + zufall() * 1.6, 0.6 + zufall());
      }
    }),
  "alt-baeume": () =>
    muster(34, (s) => {
      s.lineWidth = 1;
      s.strokeStyle = "#5f5a30";
      for (const [x, y] of [[8, 11], [25, 8], [17, 23], [31, 27]]) {
        s.fillStyle = "#a9a368";
        s.beginPath();
        s.arc(x - 1.6, y, 2.6, 0, 7);
        s.arc(x + 1.8, y - 0.5, 2.8, 0, 7);
        s.fill();
        s.beginPath();
        s.arc(x, y - 1, 3.6, 2.6, 6.6);
        s.moveTo(x + 0.2, y + 2);
        s.lineTo(x + 0.2, y + 5);
        s.lineTo(x + 3.6, y + 5);
        s.stroke();
      }
    }),
  "alt-wellen": () =>
    muster(28, (s) => {
      s.strokeStyle = "#7f988d";
      s.lineWidth = 0.9;
      for (const [x, y] of [[2, 7], [15, 20]]) {
        s.beginPath();
        s.moveTo(x, y);
        s.quadraticCurveTo(x + 3, y - 2.6, x + 6, y);
        s.quadraticCurveTo(x + 9, y + 2.6, x + 11, y);
        s.stroke();
      }
    }),
};

/** Legt die alte Karte unter alles andere. Der Rückgabewert räumt sie wieder weg. */
export function legeAlteKarte(karte: MapLibre) {
  for (const [id, male] of Object.entries(BILDER)) if (!karte.hasImage(id)) karte.addImage(id, male(), { pixelRatio: 2 });
  karte.addSource("alt-boden", BODENKACHELN);
  karte.addSource("alt-gelaende", GELAENDE);
  for (const e of EBENEN) karte.addLayer(e, UNTERSTE_EBENE);
  for (const e of NAMEN) karte.addLayer(e, "orte");
  return () => {
    if (!karte.style) return;
    for (const { id } of [...EBENEN, ...NAMEN]) karte.removeLayer(id);
    for (const id of ["alt-boden", "alt-gelaende"]) karte.removeSource(id);
  };
}
