import {
  addProtocol,
  type GeoJSONSource,
  type LayerSpecification,
  type Map as MapLibre,
  type RasterTileSource,
  removeProtocol,
} from "maplibre-gl";
import { Fog } from "./core/core";
import { SWISSTOPO, UNTERSTE_EBENE } from "./ebenen";
import { HIER, LAND } from "./land";
import { type Figur, hatModell, Modelle } from "./modelle";
import type { Ort } from "./orte";

export type Wege = { lonlat: Float64Array; anfaenge: Uint32Array };
export type Spielzug = { orte: Ort[]; gesammelt: ReadonlySet<string>; wege: Wege };

const SCHRIFT = ["Segoe UI Semibold", "Roboto Medium", "Helvetica Neue", "Arial", "sans-serif"];
const LEER = { type: "FeatureCollection" as const, features: [] };

const [west, sued, ost, nord] = HIER.rahmen;
const GELAENDE = {
  type: "raster-dem" as const,
  tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"],
  encoding: "terrarium" as const,
  tileSize: 512,
  // 13 m pro Pixel. Feiner sieht man auf dem Handy nicht, lädt aber viermal so viel.
  maxzoom: 12,
  bounds: [west - 0.76, sued - 0.4, ost + 0.93, nord + 0.38] as [number, number, number, number],
  attribution: 'Gelände: © <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">Mapterhorn</a>',
};

/** Beide haben denselben Aufbau (OpenMapTiles). */
const BODENKACHELN =
  LAND === "at"
    ? { type: "vector" as const, url: "https://tiles.openfreemap.org/planet" }
    : {
        type: "vector" as const,
        tiles: ["https://vectortiles.geo.admin.ch/tiles/ch.swisstopo.base.vt/v1.0.0/{z}/{x}/{y}.pbf"],
        maxzoom: 14,
        attribution: SWISSTOPO,
      };

const breite = (duenn: number, dick: number) =>
  ["interpolate", ["exponential", 1.6], ["zoom"], 7, duenn, 11, duenn * 2.5, 16, dick] as never;
const istKlasse = (...klassen: string[]) => ["in", ["get", "class"], ["literal", klassen]] as never;
const RUND = { "line-cap": "round" as const, "line-join": "round" as const };
const name = ["coalesce", ["get", "name:latin"], ["get", "name"]] as never;

/** Von unten nach oben. Alles hell, auch im dunklen Design. */
const BODEN: LayerSpecification[] = [
  // Sieht man nur, wenn das Gelände fehlt
  { id: "spiel-grund", type: "background", paint: { "background-color": "#c5dc9a" } },
  {
    id: "spiel-hoehe",
    type: "color-relief",
    source: "spiel-schatten",
    paint: {
      "color-relief-color": [
        "interpolate", ["linear"], ["elevation"],
        200, "#a5cf7a", 700, "#b7d885", 1300, "#cfdf97", 1900, "#d9d3a2", 2400, "#c4bba6", 2800, "#d5d3cf", 3200, "#f3f6f8", 4600, "#ffffff",
      ],
    },
  },
  {
    id: "spiel-wald",
    type: "fill",
    source: "spiel-boden",
    "source-layer": "landcover",
    filter: ["in", ["get", "subclass"], ["literal", ["forest", "wood", "scrub", "woody_plant", "loose_forest"]]],
    paint: { "fill-color": "#5da25a", "fill-opacity": 0.75, "fill-antialias": false },
  },
  {
    id: "spiel-gletscher",
    type: "fill",
    source: "spiel-boden",
    "source-layer": "landcover",
    filter: ["==", ["get", "subclass"], "glacier"],
    paint: { "fill-color": "#e6f5fc" },
  },
  {
    id: "spiel-siedlung",
    type: "fill",
    source: "spiel-boden",
    "source-layer": "landuse",
    filter: istKlasse("residential"),
    paint: { "fill-color": "#ecdcb4", "fill-opacity": 0.85 },
  },
  {
    id: "spiel-schatten",
    type: "hillshade",
    source: "spiel-schatten",
    paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": "#4b5f58", "hillshade-highlight-color": "#fffbe8" },
  },
  { id: "spiel-wasser", type: "fill", source: "spiel-boden", "source-layer": "water", paint: { "fill-color": "#57b5da" } },
  {
    id: "spiel-bach",
    type: "line",
    source: "spiel-boden",
    "source-layer": "waterway",
    filter: istKlasse("river", "canal", "stream"),
    layout: RUND,
    paint: { "line-color": "#57b5da", "line-width": breite(0.5, 5) },
  },
  {
    id: "spiel-weg",
    type: "line",
    source: "spiel-boden",
    "source-layer": "transportation",
    minzoom: 12,
    filter: istKlasse("path", "track", "footway", "trail"),
    paint: { "line-color": "#a0703f", "line-width": breite(0.2, 3), "line-dasharray": [2, 1.4] },
  },
  {
    id: "spiel-bahn",
    type: "line",
    source: "spiel-boden",
    "source-layer": "transportation",
    minzoom: 9,
    filter: istKlasse("rail"),
    paint: { "line-color": "#6d655c", "line-width": breite(0.4, 4), "line-dasharray": [1.5, 1] },
  },
  {
    id: "spiel-strasse",
    type: "line",
    source: "spiel-boden",
    "source-layer": "transportation",
    minzoom: 10,
    filter: istKlasse("primary", "secondary", "tertiary", "minor", "service"),
    layout: RUND,
    paint: { "line-color": "#fff8e4", "line-width": breite(0.3, 9) },
  },
  {
    id: "spiel-autobahn",
    type: "line",
    source: "spiel-boden",
    "source-layer": "transportation",
    filter: istKlasse("motorway", "trunk"),
    layout: RUND,
    paint: { "line-color": "#f4bd55", "line-width": breite(0.6, 14) },
  },
  {
    id: "spiel-haus",
    type: "fill-extrusion",
    source: "spiel-boden",
    "source-layer": "building",
    minzoom: 14,
    paint: {
      "fill-extrusion-color": "#f3e0c0",
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
    },
  },
];

const NAMEN: LayerSpecification[] = [
  {
    id: "spiel-seename",
    type: "symbol",
    source: "spiel-boden",
    "source-layer": "water_name",
    filter: ["==", ["get", "class"], "lake"],
    layout: { "text-field": name, "text-font": SCHRIFT, "text-size": 13, "text-max-width": 8 },
    paint: { "text-color": "#155e7d", "text-halo-color": "#d9f1fb", "text-halo-width": 1.4 },
  },
  {
    id: "spiel-gipfel",
    type: "symbol",
    source: "spiel-boden",
    "source-layer": "mountain_peak",
    minzoom: 9.5,
    filter: ["all", ["<=", ["get", "rank"], 1], ["!=", ["get", "class"], "mountain_pass"]],
    layout: { "text-field": ["concat", "▲\n", name], "text-font": SCHRIFT, "text-size": 12, "text-max-width": 8 },
    paint: { "text-color": "#4a3f35", "text-halo-color": "#fff", "text-halo-width": 1.5 },
  },
  {
    id: "spiel-ortschaft",
    type: "symbol",
    source: "spiel-boden",
    "source-layer": "place",
    filter: ["step", ["zoom"], istKlasse("city"), 8, istKlasse("city", "town"), 10.5, istKlasse("city", "town", "village")],
    layout: {
      "text-field": name,
      "text-font": SCHRIFT,
      "text-size": ["match", ["get", "class"], "city", 17, "town", 14, 12.5],
      "text-max-width": 8,
      // Weicht den Modellen aus
      "text-variable-anchor": ["center", "bottom", "top", "left", "right"],
      "text-radial-offset": 2,
      "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
    },
    paint: { "text-color": "#1b241f", "text-halo-color": "#fffdf7", "text-halo-width": 1.8 },
  },
  {
    id: "spiel-namen",
    type: "symbol",
    source: "spiel-namen",
    layout: {
      // Unsichtbar, hält aber andere Namen vom Modell fern
      "icon-image": "spiel-platz",
      "icon-offset": [0, -12],
      "icon-allow-overlap": true,
      "text-optional": true,
      "text-field": ["step", ["zoom"], "", 9, ["get", "name"]],
      "text-font": SCHRIFT,
      "text-size": 12.5,
      "text-anchor": "top",
      "text-offset": [0, 1.4],
      "text-max-width": 9,
    },
    paint: { "text-color": "#1b241f", "text-halo-color": "#fffdf7", "text-halo-width": 1.8 },
  },
];

/** Diese Ebenen ersetzen im Spiel die Modelle. */
const PAUSE = ["buendel", "buendel-zahl", "orte", "besucht", "besucht-haken"];
const QUELLEN = ["spiel-gelaende", "spiel-schatten", "spiel-boden", "spiel-namen", "spiel-nebel"];

export type Spiel = ReturnType<typeof starteSpiel>;

/** Verwandelt die Karte in die Spiel-Karte. `beende` stellt alles wieder her. */
export function starteSpiel(karte: MapLibre) {
  let nebel: Fog | undefined;
  let fassung = 0;
  let letzteWege: Wege | undefined;
  addProtocol("nebel", async ({ url }) => {
    const [z, x, y] = url.split("/").slice(-3).map(Number);
    const punkte = nebel ? new Uint8ClampedArray(nebel.tile(z, x, y)) : new Uint8ClampedArray(4 * 256 * 256);
    // Ohne die Angabe lässt Firefox die Farben, wie sie sind, und der dünne Nebel deckt alles weiss zu.
    return { data: await createImageBitmap(new ImageData(punkte, 256, 256), { premultiplyAlpha: "premultiply" }) };
  });
  const adresse = () => [`nebel://${fassung}/{z}/{x}/{y}`];

  karte.addSource("spiel-gelaende", GELAENDE);
  // Dieselben Kacheln, aber eine eigene Quelle: Gelände und Schatten brauchen sie in anderer Auflösung.
  karte.addSource("spiel-schatten", GELAENDE);
  karte.addSource("spiel-boden", BODENKACHELN);
  karte.addSource("spiel-namen", { type: "geojson", data: LEER });
  karte.addSource("spiel-nebel", { type: "raster", tiles: adresse(), tileSize: 256, minzoom: 4, maxzoom: 14 });

  // Unter die zuschaltbaren Ebenen, damit gesperrte Wege und steile Hänge auch hier sichtbar sind
  for (const e of BODEN) karte.addLayer(e, UNTERSTE_EBENE);
  karte.addLayer({ id: "spiel-nebel", type: "raster", source: "spiel-nebel" }, "umkreis-flaeche");
  const modelle = new Modelle((figuren) =>
    karte.getSource<GeoJSONSource>("spiel-namen")?.setData({
      type: "FeatureCollection",
      features: figuren.map(({ ort }) => ({
        type: "Feature",
        properties: { name: ort.name ?? ort.typ },
        geometry: { type: "Point", coordinates: [ort.lon, ort.lat] },
      })),
    }),
  );
  // Bleibt nach dem Ausschalten da: Beim schnellen Umschalten verlangt die Karte es sonst noch einmal.
  if (!karte.hasImage("spiel-platz")) {
    karte.addImage("spiel-platz", { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4) });
  }
  karte.addLayer(modelle, "gewaehlt-ring");
  for (const e of NAMEN) karte.addLayer(e, "gewaehlt-ring");
  for (const id of PAUSE) karte.setLayoutProperty(id, "visibility", "none");

  karte.setTerrain({ source: "spiel-gelaende", exaggeration: 1.4 });
  karte.setSky({ "sky-color": "#8ecbf0", "horizon-color": "#eaf6fc", "fog-color": "#eaf2f4", "sky-horizon-blend": 0.6 });
  // Drei Bildschirmpixel pro Kartenpixel sieht im Gelände niemand, das Handy rechnet aber doppelt so viel.
  karte.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  karte.setMaxPitch(70);
  karte.easeTo({ pitch: 52, duration: 1200 });

  return {
    setze({ orte, gesammelt, wege }: Spielzug) {
      const wichtig = (f: Figur) => (f.gesammelt ? 1000 : 0) + (f.ort.tipp ? 100 : 0) + (f.ort.rang ?? 0);
      const figuren = orte.filter(hatModell).map((ort) => ({ ort, gesammelt: gesammelt.has(ort.id) }));
      modelle.setze(figuren.sort((a, b) => wichtig(b) - wichtig(a)));
      if (wege === letzteWege) return;
      letzteWege = wege;
      nebel?.free();
      nebel = new Fog(wege.lonlat, wege.anfaenge);
      fassung++;
      karte.getSource<RasterTileSource>("spiel-nebel")?.setTiles(adresse());
    },
    trifft: (punkt: { x: number; y: number }) => modelle.trifft(punkt),
    beende() {
      karte.setTerrain(null);
      karte.setSky(undefined as never);
      karte.removeLayer(modelle.id);
      for (const { id } of [...BODEN, ...NAMEN]) karte.removeLayer(id);
      karte.removeLayer("spiel-nebel");
      for (const id of QUELLEN) karte.removeSource(id);
      for (const id of PAUSE) karte.setLayoutProperty(id, "visibility", "visible");
      removeProtocol("nebel");
      nebel?.free();
      nebel = undefined;
      karte.setPixelRatio(window.devicePixelRatio);
      karte.easeTo({ pitch: 0, bearing: 0, duration: 600 });
      karte.once("moveend", () => karte.setMaxPitch(60));
    },
  };
}
