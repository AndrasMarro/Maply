import {
  addProtocol,
  type ExpressionSpecification,
  GeolocateControl,
  type GeoJSONSource,
  type LngLat,
  LngLatBounds,
  type LngLatBoundsLike,
  Map as MapLibre,
  Marker,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type StyleSpecification,
  type SymbolLayerSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AUFTRITTE } from "./auftritte";
import type { Mitte } from "./auswahl";
import { type Idee, reiz, type useFusswege } from "./ausflug";
import type { Besuche } from "./besucht";
import { type Ebene, type Grundkarte, OSM, RASTER_EBENEN, RASTER_QUELLEN, sichtbareRaster } from "./ebenen";
import { APP } from "./geraet";
import { APPKARTEN, kachel, ueberDenSpeicher } from "./kachel";
import { ALLE, type KantonFlaeche, kantonName, landVon } from "./kantone";
import { dekodiere, type Punkt } from "./laden";
import { ALLE_LAENDER, AUSSENGRENZE, GANZE_KARTE, HIER, LAENDER, type Land, SPIELRAUM } from "./land";
import { ARTEN, leereNadel, NADEL, NADEL_MASS, type Ort, ortMitKennung } from "./orte";
import { abZoom } from "./punkte";
import type { Spiel, Spielzug } from "./spiel";
import { meter } from "./linie";
import type { Wegpunkt } from "./touren";
import { type Halt, ladeNetz, linienfarbe, type Netz, NETZEBENEN, STADT_WIEN } from "./netz";
import { linieVon, type Wanderung } from "./wanderungen";
import { schneideZu, ZUSCHNITT } from "./zuschnitt";

// MapLibre sucht den Worker sonst neben der gebündelten Datei, wo er nicht liegt.
setWorkerUrl(workerUrl);
addProtocol(ZUSCHNITT, schneideZu);
if (APP) addProtocol(APPKARTEN.split(":")[0], kachel);

const DEUTSCH = {
  "AttributionControl.ToggleAttribution": "Quellen anzeigen",
  "GeolocateControl.FindMyLocation": "Meinen Standort zeigen",
  "GeolocateControl.LocationNotAvailable": "Standort nicht verfügbar",
  "Map.Title": "Karte",
  "NavigationControl.ResetBearing": "Nach Norden ausrichten",
  "NavigationControl.ZoomIn": "Vergrössern",
  "NavigationControl.ZoomOut": "Verkleinern",
};

export const istBreit = () => window.matchMedia("(min-width: 720px)").matches;

/** So weit reicht die Leiste von links über die Karte. */
const leistenrand = () => (istBreit() ? (document.querySelector(".leiste")?.getBoundingClientRect().right ?? 0) : 0);

/** Rand um einen Ausschnitt. Auf breiten Bildschirmen liegt links die Leiste über der Karte (siehe style.css). */
export function rand(abstand: number) {
  // Rechts liegen Knöpfe, und am Ziel steht noch sein Name. Am Handy liegen auch oben Knöpfe.
  const breit = istBreit();
  return { top: abstand + (breit ? 0 : 90), bottom: abstand, right: abstand + (breit ? 70 : 24), left: abstand + leistenrand() };
}

export function zeigeRahmen(karte: MapLibre | undefined, rahmen: LngLatBoundsLike, maxZoom = 16, abstand = 48) {
  karte?.fitBounds(rahmen, { padding: rand(abstand), maxZoom });
}

export function zeigePunkt(karte: MapLibre | undefined, { lon, lat }: { lon: number; lat: number }) {
  if (karte) zeigeRahmen(karte, [lon, lat, lon, lat], Math.max(14, karte.getZoom()));
}

/** Hält die eigene Position in der Mitte, solange man die Karte nicht selbst wegschiebt. */
export function folge(karte: MapLibre, von: Punkt | undefined, zu: Punkt) {
  if (!von) return zeigePunkt(karte, { lon: zu[0], lat: zu[1] });
  const offset: [number, number] = [leistenrand() / 2, 0];
  const { clientWidth, clientHeight } = karte.getContainer();
  const { x, y } = karte.project(von);
  if (Math.hypot(x - clientWidth / 2 - offset[0], y - clientHeight / 2) < 60) karte.easeTo({ center: zu, offset });
}

/** Start und Ziel, bei einem Rundweg beides an einer Stelle */
function enden(linie: Punkt[]) {
  const [start, ziel] = [linie[0], linie.at(-1)!];
  const rund = meter(start, ziel) < 100;
  const punkt = (ende: string, coordinates: Punkt) => ({
    type: "Feature" as const,
    properties: { ende },
    geometry: { type: "Point" as const, coordinates },
  });
  return rund ? [punkt("Start und Ziel", start)] : [punkt("Start", start), punkt("Ziel", ziel)];
}

const LEER = { type: "FeatureCollection" as const, features: [] };
const SCHRIFT = ["Segoe UI Semibold", "Roboto Medium", "Helvetica Neue", "Arial", "sans-serif"];

/** Jenseits der Grenze hat die Karte nur auf Übersichten nichts zu bieten. Nah an der Grenze braucht es das Ausland. */
const NUR_UEBERSICHT = ["interpolate", ["linear"], ["zoom"], 9, 1, 10.5, 0] as ExpressionSpecification;

/** Bis hierher lassen sich Kantone antippen, näher dran zählen Orte und Routen. */
const KANTONE_BIS = 10;

/** Die Karte sieht im hellen und im dunklen Design gleich aus, nur die Bedienung drumherum wechselt. */
const FLAECHE = "#e8ecec";
const TINTE = "#1b241f";
const WALD = "#245b46";
const ARTFARBE = ["match", ["get", "art"], ...Object.entries(ARTEN).flatMap(([art, { farbe }]) => [art, farbe]), TINTE] as unknown as ExpressionSpecification;
/** Nadeln stehen mit der Spitze auf dem Ort. */
const AUF_DER_SPITZE = {
  "icon-anchor": "bottom",
  "icon-offset": [0, 4],
  "icon-allow-overlap": true,
} satisfies SymbolLayerSpecification["layout"];

/** Grenzen der Kantone und Bundesländer, aus der Nähe breiter */
const GRENZBREITE = (weit: number, nah: number) =>
  ["interpolate", ["linear"], ["zoom"], 6, weit, 13, nah] as ExpressionSpecification;

const NETZ = NETZEBENEN(SCHRIFT);
/** Weiter weg stehen dort die Namen der Kantone. */
const NAMEN_AB = 9;
/** Der Name steht neben dem Kopf der Nadel, rechts oder links, wo Platz ist. */
const NAME_DANEBEN = {
  "text-font": SCHRIFT,
  "text-size": 14.5,
  "text-variable-anchor-offset": ["left", [1.25, -1.5], "right", [-1.25, -1.5], "top", [0, 0.3]],
  "text-justify": "auto",
  "text-max-width": 9,
  "text-line-height": 1.1,
} satisfies SymbolLayerSpecification["layout"];

const STIL: StyleSpecification = {
  version: 8,
  sources: {
    ...RASTER_QUELLEN,
    // Alles ausser den drei Ländern, damit sie auf der Übersicht als Insel dastehen
    ausland: {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [[[-40, 25], [60, 25], [60, 65], [-40, 65], [-40, 25]], AUSSENGRENZE] },
      },
    },
    grenze: {
      type: "geojson",
      // Die Grenze von Liechtenstein steckt in den beiden anderen.
      data: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: [LAENDER.ch.umriss, LAENDER.at.umriss] } },
    },
    kantone: { type: "geojson", data: LEER, tolerance: 0.2 },
    "kantone-namen": {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: Object.keys(AUFTRITTE).map((kurz) => ({
          type: "Feature",
          // Auf der Übersicht haben die kleinen Kantone nur für ihr Kürzel Platz.
          properties: { knapp: landVon(kurz) === "at" ? kantonName(kurz) : kurz, name: kantonName(kurz) },
          geometry: { type: "Point", coordinates: AUFTRITTE[kurz].mitte },
        })),
      },
    },
    kanton: { type: "geojson", data: LEER },
    routen: {
      type: "geojson",
      data: LEER,
      attribution: `Routen: <a href="https://www.astra.admin.ch/" target="_blank" rel="noopener">ASTRA</a>, ${OSM}`,
    },
    "netz-linien": { type: "geojson", data: LEER, attribution: STADT_WIEN },
    "netz-halte": { type: "geojson", data: LEER },
    tour: { type: "geojson", data: LEER },
    spur: { type: "geojson", data: LEER },
    zeiger: { type: "geojson", data: LEER },
    ausflug: { type: "geojson", data: LEER },
    besucht: { type: "geojson", data: LEER },
    umkreis: { type: "geojson", data: LEER },
    orte: {
      type: "geojson",
      data: LEER,
      attribution: `Orte: ${OSM}, Wikidata, Schweizer Armee, armasuisse`,
    },
    gewaehlt: { type: "geojson", data: LEER },
  },
  layers: [
    { id: "hintergrund", type: "background", paint: { "background-color": FLAECHE } },
    ...RASTER_EBENEN,
    {
      id: "ausland",
      type: "fill",
      source: "ausland",
      paint: { "fill-color": FLAECHE, "fill-opacity": NUR_UEBERSICHT, "fill-antialias": false },
    },
    {
      id: "grenze",
      type: "line",
      source: "grenze",
      layout: { "line-join": "round" },
      paint: { "line-color": WALD, "line-width": 1.5, "line-opacity": NUR_UEBERSICHT },
    },
    {
      id: "kantone",
      type: "fill",
      source: "kantone",
      maxzoom: KANTONE_BIS,
      paint: {
        "fill-color": WALD,
        "fill-opacity": ["case", ["boolean", ["feature-state", "drauf"], false], 0.22, 0],
        "fill-antialias": false,
      },
    },
    {
      id: "kantone-rand",
      type: "line",
      source: "kantone",
      layout: { "line-join": "round" },
      paint: { "line-color": "#fff", "line-width": GRENZBREITE(3.4, 7), "line-opacity": 0.75 },
    },
    {
      id: "kantone-linie",
      type: "line",
      source: "kantone",
      layout: { "line-join": "round" },
      paint: { "line-color": WALD, "line-width": GRENZBREITE(1.3, 3), "line-opacity": 0.9 },
    },
    // Alles ausser dem gewählten Kanton
    {
      id: "kanton-maske",
      type: "fill",
      source: "kanton",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "fill-color": FLAECHE,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.72, 14, 0.35],
        "fill-antialias": false,
      },
    },
    {
      id: "kanton-linie",
      type: "line",
      source: "kanton",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-join": "round" },
      paint: { "line-color": WALD, "line-width": 3 },
    },
    {
      id: "routen",
      type: "line",
      source: "routen",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#15803d",
        "line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.2, 10, 2.2, 13, 4],
        "line-opacity": 0.85,
      },
    },
    ...NETZ.bahnen,
    ...NETZ.ubahn,
    { id: "umkreis-flaeche", type: "fill", source: "umkreis", paint: { "fill-color": "#1769e0", "fill-opacity": 0.07 } },
    { id: "umkreis", type: "line", source: "umkreis", paint: { "line-color": "#1769e0", "line-width": 2 } },
    {
      id: "tour-rand",
      type: "line",
      source: "tour",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#fff", "line-width": 8 },
    },
    {
      id: "tour",
      type: "line",
      source: "tour",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#c8102e", "line-width": 4.5 },
    },
    {
      id: "tour-luftlinie",
      type: "line",
      source: "tour",
      filter: ["==", ["get", "weg"], false],
      paint: { "line-color": "#fff", "line-width": 5, "line-dasharray": [0.6, 1.6] },
    },
    {
      id: "spur-rand",
      type: "line",
      source: "spur",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#fff", "line-width": 8 },
    },
    {
      id: "spur",
      type: "line",
      source: "spur",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#1769e0", "line-width": 4.5 },
    },
    // Alle Linien liegen unter den Orten. Über den 3D-Modellen der Spiel-Karte bekämen sie im Gelände Streifen.
    {
      id: "ausflug-rand",
      type: "line",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": "#fff", "line-width": 6, "line-opacity": 0.85 },
    },
    {
      id: "ausflug-linie",
      type: "line",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": ["get", "farbe"], "line-width": 3.5 },
    },
    {
      id: "ausflug-luftlinie",
      type: "line",
      source: "ausflug",
      filter: ["==", ["get", "weg"], false],
      // Weisse Lücken: Das ist eine Luftlinie und kein Weg.
      paint: { "line-color": "#fff", "line-width": 4, "line-dasharray": [0.6, 1.6] },
    },
    {
      id: "kantone-namen",
      type: "symbol",
      source: "kantone-namen",
      maxzoom: KANTONE_BIS,
      layout: {
        "text-field": ["step", ["zoom"], ["get", "knapp"], 8, ["get", "name"]],
        "text-font": SCHRIFT,
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 13, 9, 18],
        // Weicht den Nadeln aus, wenn die Mitte schon besetzt ist.
        "text-variable-anchor": ["center", "top", "bottom", "left", "right", "top-left", "top-right", "bottom-left", "bottom-right"],
        "text-radial-offset": 1.1,
      },
      paint: { "text-color": WALD, "text-halo-color": "#fff", "text-halo-width": 2.2 },
    },
    {
      // Was als Nächstes eine Nadel bekommt, ist schon als Punkt da.
      id: "orte-punkte",
      type: "circle",
      source: "orte",
      filter: ["==", ["get", "ab"], ["+", ["floor", ["zoom"]], 1]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 6, 3, 12, 5],
        "circle-color": ARTFARBE,
        "circle-stroke-color": "#fff",
        "circle-stroke-width": 1.5,
      },
    },
    {
      id: "orte",
      type: "symbol",
      source: "orte",
      filter: ["<=", ["get", "ab"], ["floor", ["zoom"]]],
      layout: {
        "icon-image": ["get", "art"],
        ...AUF_DER_SPITZE,
        // Den Platz für den Namen bekommt zuerst, was wichtiger ist.
        "symbol-sort-key": ["get", "ab"],
        "text-field": ["step", ["zoom"], "", NAMEN_AB, ["get", "name"]],
        ...NAME_DANEBEN,
        "text-optional": true,
      },
      paint: { "text-color": ARTFARBE, "text-halo-color": "#fff", "text-halo-width": 3 },
    },
    {
      id: "besucht",
      type: "symbol",
      source: "besucht",
      layout: { "icon-image": ["get", "art"], ...AUF_DER_SPITZE },
    },
    {
      id: "ausflug",
      type: "symbol",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "Point"],
      layout: {
        "icon-image": ["get", "bild"],
        ...AUF_DER_SPITZE,
        // Eine blosse Zahl sähe aus, als lägen hier so viele Orte.
        "text-field": ["concat", "Halt ", ["get", "nummer"], ": ", ["get", "name"]],
        ...NAME_DANEBEN,
        "text-optional": true,
      },
      paint: { "text-color": ["get", "farbe"], "text-halo-color": "#fff", "text-halo-width": 3 },
    },
    {
      id: "ausflug-zahl",
      type: "symbol",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "Point"],
      layout: {
        "text-field": ["to-string", ["get", "nummer"]],
        "text-font": SCHRIFT,
        "text-size": 16,
        // Mitten im Kopf der Nadel
        "text-offset": [0, -1.37],
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: { "text-color": "#fff" },
    },
    {
      id: "spur-ende",
      type: "circle",
      source: "spur",
      filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-radius": 8, "circle-color": "#1769e0", "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
    },
    {
      id: "zeiger",
      type: "circle",
      source: "zeiger",
      paint: { "circle-radius": 7, "circle-color": "#1769e0", "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
    },
    {
      id: "tour-enden",
      type: "circle",
      source: "tour",
      filter: ["has", "ende"],
      paint: {
        "circle-radius": 8,
        "circle-color": ["match", ["get", "ende"], "Ziel", "#c8102e", "#15803d"],
        "circle-stroke-color": "#fff",
        "circle-stroke-width": 3,
      },
    },
    {
      id: "tour-enden-namen",
      type: "symbol",
      source: "tour",
      filter: ["has", "ende"],
      layout: {
        "text-field": ["get", "ende"],
        "text-font": SCHRIFT,
        "text-size": 15,
        "text-variable-anchor-offset": ["top", [0, 0.9], "bottom", [0, -0.9], "left", [1, 0], "right", [-1, 0]],
        "text-justify": "auto",
      },
      paint: { "text-color": TINTE, "text-halo-color": "#fff", "text-halo-width": 3 },
    },
    {
      id: "gewaehlt-ring",
      type: "circle",
      source: "gewaehlt",
      // Orte bekommen stattdessen eine grössere Nadel.
      filter: ["!", ["has", "art"]],
      paint: { "circle-radius": 8, "circle-color": "#1769e0", "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
    },
    {
      id: "gewaehlt",
      type: "symbol",
      source: "gewaehlt",
      filter: ["has", "art"],
      layout: {
        "icon-image": ["get", "art"],
        ...AUF_DER_SPITZE,
        "icon-size": 1.35,
        "text-field": ["get", "name"],
        ...NAME_DANEBEN,
        "text-size": 16,
        "text-optional": true,
      },
      paint: { "text-color": ARTFARBE, "text-halo-color": "#fff", "text-halo-width": 3 },
    },
    {
      id: "besucht-haken",
      type: "symbol",
      source: "besucht",
      layout: { "icon-image": "haken", "icon-offset": [12, -34], "icon-allow-overlap": true },
    },
  ],
};

/** Tag eins und zwei eines Ausflugs, gleich wie `.nummer` in style.css */
const TAGESFARBEN = ["#245b46", "#1d4ed8"];

const HAKEN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="78" height="78" viewBox="0 0 26 26"><circle cx="13" cy="13" r="8" ' +
  'fill="#15803d" stroke="#fff" stroke-width="2"/><path d="m9.5 13.2 2.5 2.5 4.6-5" fill="none" stroke="#fff" ' +
  'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

async function ladeSymbole(karte: MapLibre) {
  const haken = `data:image/svg+xml,${encodeURIComponent(HAKEN)}`;
  await Promise.all(
    Object.entries({ ...NADEL, haken, ...Object.fromEntries(TAGESFARBEN.map((f, t) => [`halt${t}`, leereNadel(f)])) }).map(async ([art, quelle]) => {
      const [breit, hoch] = art === "haken" ? [26, 26] : NADEL_MASS;
      const bild = new Image(breit * 3, hoch * 3);
      bild.src = quelle;
      await bild.decode();
      karte.addImage(art, bild, { pixelRatio: 3 });
    }),
  );
}

/** Kreis als Vieleck. Auf 50 km bleibt der Fehler unter einem Prozent. */
function kreis({ lon, lat }: Mitte, km: number) {
  const punkte = Array.from({ length: 97 }, (_, i) => {
    const w = (i / 96) * 2 * Math.PI;
    const breite = km / 111.195;
    return [lon + (breite / Math.cos((lat * Math.PI) / 180)) * Math.cos(w), lat + breite * Math.sin(w)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [punkte] } };
}

export const rahmenLinie = (punkte: Punkt[]) => punkte.reduce((b, p) => b.extend(p), new LngLatBounds());

export const rahmenKanton = (k: KantonFlaeche) =>
  rahmenLinie(k.geometry.coordinates.flatMap(([aussen]) => aussen as Punkt[]));

/** Zeigt die Stelle aus dem Höhenprofil, am Rest der Oberfläche vorbei, damit es nicht ruckelt. */
export const setzeZeiger = (karte: MapLibre | undefined, punkt?: Punkt) =>
  karte
    ?.getSource<GeoJSONSource>("zeiger")
    ?.setData(
      punkt ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: punkt } } : LEER,
    );

/** Die Fläche rundherum mit den Teilen des Kantons als Löchern, dazu fremde Inseln im Kanton und der Rand */
function maske({ geometry }: KantonFlaeche) {
  const teile = geometry.coordinates;
  const welt = [[-40, 25], [60, 25], [60, 65], [-40, 65], [-40, 25]];
  const flaechen = [[welt, ...teile.map(([aussen]) => aussen)], ...teile.flatMap(([, ...inseln]) => inseln.map((i) => [i]))];
  return {
    type: "FeatureCollection" as const,
    features: [
      ...flaechen.map((coordinates) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Polygon" as const, coordinates },
      })),
      ...teile.flat().map((coordinates) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "LineString" as const, coordinates },
      })),
    ],
  };
}

export const rahmenUm = (orte: { lon: number; lat: number }[]) =>
  orte.reduce((b, o) => b.extend([o.lon, o.lat]), new LngLatBounds());

export function umkreisRahmen(mitte: Mitte, km: number) {
  return kreis(mitte, km).geometry.coordinates[0].reduce(
    (b, p) => b.extend(p as [number, number]),
    new LngLatBounds(),
  );
}

type Props = {
  orte: Ort[];
  /** Ein Ort mit Symbol oder eine Stelle aus der Suche */
  gewaehlt?: { lon: number; lat: number; art?: string; name?: string };
  umkreis?: { mitte: Mitte; km: number };
  grundkarte: Grundkarte;
  ebenen: Ebene[];
  /** Ob das Netz in Wien schon gebraucht wird */
  mitNetz: boolean;
  kantone: KantonFlaeche[];
  /** Kürzel des hervorgehobenen Kantons */
  kanton?: string;
  /** Wanderungen zum Antippen, auf Wunsch schon auf der Übersicht */
  routen: Wanderung[];
  routenUeberall: boolean;
  /** `weg: false` heisst Luftlinie */
  tour?: { linie: Punkt[]; weg: boolean; /** Start und Ziel anschreiben */ enden?: boolean };
  /** Was die laufende Aufnahme bisher hat */
  spur?: Punkt[];
  /** Beim Planen setzt ein Klick Punkte, sie lassen sich ziehen. */
  plan?: {
    punkte: Wegpunkt[];
    onDazu: (p: Wegpunkt, aufRoute: boolean) => void;
    onVersetze: (i: number, p: Wegpunkt) => void;
  };
  ausflug?: Idee;
  fusswege: ReturnType<typeof useFusswege>;
  besuche: Besuche;
  /** Nur in der Spiel-Karte */
  spiel?: Spielzug;
  onSpielFehler: () => void;
  onWaehle: (ort: Ort) => void;
  onWanderung: (id: string) => void;
  onKanton: (kurz: string) => void;
  onHalt: (h: Halt) => void;
  onBereit: (karte: MapLibre) => void;
  /** Die Karte ist weg, gleich kommt eine neue. */
  onVerloren: () => void;
  /** Die Karte steht nach einer Bewegung wieder still. */
  onBewegt: (karte: MapLibre) => void;
};

/** Wo man hinschaut: die Mitte der Karte ohne den Teil unter der Leiste */
export function blickpunkt(karte: MapLibre) {
  const { left } = rand(0);
  const { clientWidth, clientHeight } = karte.getContainer();
  const { lng, lat } = karte.unproject([(left + clientWidth) / 2, clientHeight / 2]);
  return { lon: lng, lat };
}

/** Länder, von denen man mehr als einen Zipfel sieht */
export function sichtbareLaender(karte: MapLibre): Land[] {
  const { left } = rand(0);
  const { clientWidth, clientHeight } = karte.getContainer();
  return ALLE_LAENDER.filter((l) => {
    const regionen = Object.keys(ALLE[l]);
    const da = regionen.filter((k) => {
      const { x, y } = karte.project(AUFTRITTE[k].mitte);
      return x > left && x < clientWidth && y > 0 && y < clientHeight;
    });
    return da.length >= Math.min(3, regionen.length);
  });
}

export function Karte(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [karte, setKarte] = useState<MapLibre>();
  const [fehler, setFehler] = useState(false);
  const [spiel, setSpiel] = useState<Spiel>();
  const laufendes = useRef<Spiel>(undefined);
  laufendes.current = spiel;
  const netz = useRef<Netz>(undefined);
  const aktuell = useRef(p);
  aktuell.current = p;
  const [anlauf, setAnlauf] = useState(0);
  const verluste = useRef<number[]>([]);
  const ausschnitt = useRef<{ center: LngLat; zoom: number }>(undefined);

  useEffect(() => {
    // Wer die Grafik in einer Minute viermal verliert, bekommt sie nicht mehr stabil.
    if (verluste.current.length > 3) return setFehler(true);
    let gilt = true;
    try {
      const m = new MapLibre({
        container: box.current!,
        style: STIL,
        ...(ausschnitt.current ?? { bounds: HIER.rahmen, fitBoundsOptions: { padding: rand(12) } }),
        maxBounds: SPIELRAUM,
        maxZoom: 19,
        locale: DEUTSCH,
        transformRequest: APP ? ueberDenSpeicher : undefined,
      });
      // Weiter weg als alle Länder gibt es nichts zu sehen.
      const grenzeZoom = () => {
        const zoom = m.cameraForBounds(GANZE_KARTE, { padding: rand(12) })?.zoom;
        if (zoom) m.setMinZoom(zoom - 0.5);
      };
      grenzeZoom();
      m.on("resize", grenzeZoom);
      m.addControl(new NavigationControl(), "top-right");
      m.addControl(new GeolocateControl({ trackUserLocation: true }), "top-right");
      m.addControl(new ScaleControl(), "bottom-right");

      m.once("style.load", () => {
        ladeSymbole(m).then(
          () => {
            if (!gilt) return;
            setKarte(m);
            aktuell.current.onBereit(m);
            m.on("moveend", () => aktuell.current.onBewegt(m));
          },
          (e) => console.error("Symbole", e),
        );
      });

      // Der Browser nimmt die Grafik manchmal weg, am Handy vor allem im Hintergrund. MapLibre verwirft dann den ganzen
      // Stil, und jeder Zugriff darauf stürzt ab. Darum kommt eine neue Karte an denselben Ort, sobald jemand hinschaut.
      m.on("webglcontextlost", () => {
        gilt = false;
        const jetzt = Date.now();
        verluste.current = [...verluste.current.filter((t) => jetzt - t < 60_000), jetzt];
        ausschnitt.current = { center: m.getCenter(), zoom: m.getZoom() };
        flushSync(() => {
          setKarte(undefined);
          aktuell.current.onVerloren();
        });
        const beginne = () => {
          if (document.hidden) return;
          document.removeEventListener("visibilitychange", beginne);
          setAnlauf((n) => n + 1);
        };
        document.addEventListener("visibilitychange", beginne);
        beginne();
      });

      // Etwas Spielraum um den Finger, denn die Punkte sind klein.
      const treffer = ({ x, y }: { x: number; y: number }, r: number) =>
        m.getLayer("orte") &&
        m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], {
          layers: ["ausflug", "besucht", "orte", "orte-punkte", "ubahn-halte", "bahnen-halte", "routen"],
        })[0];
      const kantonBei = (punkt: { x: number; y: number }) =>
        m.getLayer("kantone") && m.queryRenderedFeatures([punkt.x, punkt.y], { layers: ["kantone"] })[0];
      m.on("click", (e) => {
        const figur = laufendes.current?.trifft(e.point);
        if (figur) return aktuell.current.onWaehle(figur);
        const f = treffer(e.point, 8);
        const { plan } = aktuell.current;
        if (plan && (!f || f.layer.id === "routen")) {
          const { x, y } = e.point;
          const aufRoute = m.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: ["tour"] }).length > 0;
          plan.onDazu({ lon: e.lngLat.lng, lat: e.lngLat.lat }, aufRoute);
        } else if (!f) {
          const k = kantonBei(e.point);
          if (k) aktuell.current.onKanton(k.properties.kurz);
        } else if (f.layer.id === "routen") {
          aktuell.current.onWanderung(f.properties.id);
        } else if (f.source === "netz-halte") {
          aktuell.current.onHalt(netz.current!.haltestellen[f.properties.nummer]);
        } else {
          const { id } = f.properties;
          const ort = ortMitKennung(id) ?? aktuell.current.besuche[id]?.ort;
          if (ort) aktuell.current.onWaehle(ort);
        }
      });
      let drauf: string | number | undefined;
      const beruehre = (id?: string | number) => {
        if (id === drauf) return;
        if (drauf !== undefined) m.removeFeatureState({ source: "kantone", id: drauf });
        if (id !== undefined) m.setFeatureState({ source: "kantone", id }, { drauf: true });
        drauf = id;
      };
      m.on("mousemove", (e) => {
        const figur = laufendes.current?.trifft(e.point);
        const f = figur ? undefined : treffer(e.point, 2);
        const { plan, kanton } = aktuell.current;
        const k = figur || f || plan ? undefined : kantonBei(e.point);
        beruehre(k?.properties.kurz === kanton ? undefined : k?.id);
        m.getCanvas().style.cursor =
          plan && !figur && (!f || f.layer.id === "routen") ? "crosshair" : figur || f || k ? "pointer" : "";
      });
      m.on("mouseout", () => beruehre());
      return () => {
        gilt = false;
        setKarte(undefined);
        m.remove();
      };
    } catch (e) {
      console.error("Karte", e);
      setFehler(true);
    }
  }, [anlauf]);

  useEffect(() => {
    if (!karte) return;
    const zeige = (id: string, an: boolean) => karte.setLayoutProperty(id, "visibility", an ? "visible" : "none");
    const an = sichtbareRaster(spiel ? undefined : p.grundkarte, p.ebenen);
    for (const { id } of RASTER_EBENEN) zeige(id, an.has(id));
    zeige("routen", p.ebenen.includes("routen"));
    for (const teil of ["ubahn", "bahnen"] as const) for (const { id } of NETZ[teil]) zeige(id, p.ebenen.includes(teil));
  }, [karte, p.grundkarte, p.ebenen, spiel]);

  useEffect(() => {
    if (!karte || !p.mitNetz) return;
    ladeNetz().then(
      (n) => {
        netz.current = n;
        if (!karte.style) return;
        karte.getSource<GeoJSONSource>("netz-linien")?.setData({
          type: "FeatureCollection",
          features: n.linien.map(({ name, typ, linie }) => ({
            type: "Feature",
            properties: { typ, farbe: linienfarbe(name.split(", ")[0]) },
            geometry: { type: "LineString", coordinates: dekodiere(linie) },
          })),
        });
        karte.getSource<GeoJSONSource>("netz-halte")?.setData({
          type: "FeatureCollection",
          features: n.haltestellen.map(({ name, typ, lon, lat }, nummer) => ({
            type: "Feature",
            properties: { nummer, name, typ },
            geometry: { type: "Point", coordinates: [lon, lat] },
          })),
        });
      },
      (e) => console.error("Liniennetz", e),
    );
  }, [karte, p.mitNetz]);

  // Die Spiel-Karte ist ein eigenes Stück Code und lädt erst hier.
  const imSpiel = Boolean(p.spiel);
  useEffect(() => {
    if (!karte || !imSpiel) return;
    let gilt = true;
    let neu: Spiel | undefined;
    import("./spiel").then(
      ({ starteSpiel }) => {
        if (!gilt) return;
        neu = starteSpiel(karte);
        setSpiel(neu);
      },
    ).catch((e) => {
      console.error("Spiel-Karte", e);
      if (gilt) aktuell.current.onSpielFehler();
    });
    return () => {
      gilt = false;
      setSpiel(undefined);
      neu?.beende();
    };
  }, [karte, imSpiel]);
  useEffect(() => {
    if (p.spiel) spiel?.setze(p.spiel);
  }, [spiel, p.spiel]);

  useEffect(() => {
    karte?.getSource<GeoJSONSource>("kantone")?.setData({ type: "FeatureCollection", features: p.kantone });
  }, [karte, p.kantone]);

  useEffect(() => {
    const k = p.kantone.find((k) => k.properties.kurz === p.kanton);
    karte?.getSource<GeoJSONSource>("kanton")?.setData(k ? maske(k) : LEER);
  }, [karte, p.kantone, p.kanton]);

  useEffect(() => {
    karte?.getSource<GeoJSONSource>("routen")?.setData({
      type: "FeatureCollection",
      features: p.routen.map((w) => ({
        type: "Feature",
        properties: { id: w.id },
        geometry: { type: "LineString", coordinates: linieVon(w) },
      })),
    });
  }, [karte, p.routen]);

  useEffect(() => {
    karte?.setLayerZoomRange("routen", p.routenUeberall ? 0 : KANTONE_BIS, 24);
  }, [karte, p.routenUeberall]);

  useEffect(() => {
    // Zuerst die Höhepunkte, dann Bekanntes, dann alles mit Namen
    // Die Halte der Ausflugsidee haben schon ihre eigene Nadel.
    const halte = new Set(p.ausflug?.flat().map((o) => o.id));
    const orte = halte.size ? p.orte.filter((o) => !halte.has(o.id)) : p.orte;
    const ab = abZoom(orte, (o) => (o.tipp ? 100 : 0) + reiz(o) + (o.rang ?? 0) / 100 + (o.name ? 0.5 : 0));
    karte?.getSource<GeoJSONSource>("orte")?.setData({
      type: "FeatureCollection",
      features: orte.map((o, i) => ({
        type: "Feature",
        properties: { id: o.id, art: o.art, name: o.name ?? "", ab: ab[i] },
        geometry: { type: "Point", coordinates: [o.lon, o.lat] },
      })),
    });
  }, [karte, p.orte, p.ausflug]);

  useEffect(() => {
    karte?.getSource<GeoJSONSource>("besucht")?.setData({
      type: "FeatureCollection",
      features: Object.values(p.besuche).map(({ ort: o }) => ({
        type: "Feature",
        properties: { id: o.id, art: o.art },
        geometry: { type: "Point", coordinates: [o.lon, o.lat] },
      })),
    });
  }, [karte, p.besuche]);

  useEffect(() => {
    let nummer = 0;
    karte?.getSource<GeoJSONSource>("ausflug")?.setData({
      type: "FeatureCollection",
      features: (p.ausflug ?? []).flatMap((tag, t) => {
        const farbe = TAGESFARBEN[t];
        return [
          {
            type: "Feature" as const,
            properties: { farbe, weg: typeof p.fusswege[t] === "object" },
            geometry: {
              type: "LineString" as const,
              coordinates: typeof p.fusswege[t] === "object" ? p.fusswege[t].linie : tag.map((o) => [o.lon, o.lat]),
            },
          },
          ...tag.map((o) => ({
            type: "Feature" as const,
            properties: { id: o.id, farbe, bild: `halt${t}`, nummer: ++nummer, name: o.name ?? o.typ },
            geometry: { type: "Point" as const, coordinates: [o.lon, o.lat] },
          })),
        ];
      }),
    });
  }, [karte, p.ausflug, p.fusswege]);

  useEffect(() => {
    karte
      ?.getSource<GeoJSONSource>("tour")
      ?.setData(
        p.tour
          ? {
              type: "FeatureCollection",
              features: [
                { type: "Feature", properties: { weg: p.tour.weg }, geometry: { type: "LineString", coordinates: p.tour.linie } },
                ...(p.tour.enden ? enden(p.tour.linie) : []),
              ],
            }
          : LEER,
      );
  }, [karte, p.tour]);

  useEffect(() => {
    const linie = p.spur;
    karte?.getSource<GeoJSONSource>("spur")?.setData(
      linie?.length
        ? {
            type: "FeatureCollection",
            features: [
              ...(linie.length > 1
                ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: linie } }]
                : []),
              { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: linie.at(-1)! } },
            ],
          }
        : LEER,
    );
  }, [karte, p.spur]);

  const wegpunkte = p.plan?.punkte;
  useEffect(() => {
    if (!karte || !wegpunkte) return;
    const marken = wegpunkte.map((q, i) => {
      const element = document.createElement("div");
      element.className = "wegpunkt";
      element.textContent = String(i + 1);
      // Ein Klick auf den Punkt soll nicht darunter einen zweiten setzen.
      element.addEventListener("click", (e) => e.stopPropagation());
      const marke = new Marker({ element, draggable: true }).setLngLat([q.lon, q.lat]).addTo(karte);
      marke.on("dragend", () => {
        const { lng, lat } = marke.getLngLat();
        aktuell.current.plan?.onVersetze(i, { lon: lng, lat });
      });
      return marke;
    });
    return () => marken.forEach((m) => m.remove());
  }, [karte, wegpunkte]);

  useEffect(() => {
    const u = p.umkreis;
    karte?.getSource<GeoJSONSource>("umkreis")?.setData(u ? kreis(u.mitte, u.km) : LEER);
  }, [karte, p.umkreis]);

  useEffect(() => {
    const g = p.gewaehlt;
    karte?.getSource<GeoJSONSource>("gewaehlt")?.setData(
      g
        ? {
            type: "Feature",
            properties: g.art ? { art: g.art, name: g.name ?? "" } : {},
            geometry: { type: "Point", coordinates: [g.lon, g.lat] },
          }
        : LEER,
    );
  }, [karte, p.gewaehlt]);

  if (fehler) {
    return (
      <p className="karte kartenfehler" role="alert">
        Die Karte braucht WebGL, das dieser Browser gerade nicht anbietet. Aktualisiere den Browser oder schalte die
        Hardware-Beschleunigung ein.
      </p>
    );
  }
  return <div className="karte" ref={box} />;
}
