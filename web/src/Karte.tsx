import {
  GeolocateControl,
  type GeoJSONSource,
  LngLatBounds,
  type LngLatBoundsLike,
  Map as MapLibre,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";
import type { Mitte } from "./auswahl";
import { GRUNDKARTEN, type Grundkarte, RASTER_EBENEN, RASTER_QUELLEN } from "./ebenen";
import { type Ort, ortMitNummer, SYMBOL } from "./orte";

// MapLibre sucht den Worker sonst neben der gebündelten Datei, wo er nicht liegt.
setWorkerUrl(workerUrl);

const SCHWEIZ: [number, number, number, number] = [5.9, 45.8, 10.55, 47.85];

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

/** Rand um einen Ausschnitt. Auf breiten Bildschirmen liegt links die Leiste über der Karte (siehe style.css). */
function rand(abstand: number) {
  return { top: abstand, bottom: abstand, right: abstand, left: abstand + (istBreit() ? 372 : 0) };
}

export function zeigeRahmen(karte: MapLibre | undefined, rahmen: LngLatBoundsLike, maxZoom = 16) {
  karte?.fitBounds(rahmen, { padding: rand(48), maxZoom });
}

export function zeigePunkt(karte: MapLibre | undefined, { lon, lat }: { lon: number; lat: number }) {
  if (karte) zeigeRahmen(karte, [lon, lat, lon, lat], Math.max(14, karte.getZoom()));
}

const LEER = { type: "FeatureCollection" as const, features: [] };
const SCHRIFT = ["Segoe UI Semibold", "Roboto Medium", "Helvetica Neue", "Arial", "sans-serif"];
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const STIL: StyleSpecification = {
  version: 8,
  sources: {
    ...RASTER_QUELLEN,
    tour: { type: "geojson", data: LEER },
    umkreis: { type: "geojson", data: LEER },
    orte: {
      type: "geojson",
      data: LEER,
      cluster: true,
      clusterRadius: 46,
      clusterMaxZoom: 15,
      clusterMinPoints: 3,
      attribution: `Orte: ${OSM}, Wikidata, Schweizer Armee`,
    },
    gewaehlt: { type: "geojson", data: LEER },
  },
  layers: [
    // Farbton der Landeskarte, sichtbar ausserhalb ihres Gebiets
    { id: "hintergrund", type: "background", paint: { "background-color": "#e8ecec" } },
    ...RASTER_EBENEN,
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
      id: "buendel",
      type: "circle",
      source: "orte",
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#fffdf7",
        "circle-stroke-color": "#245b46",
        "circle-stroke-width": 2.5,
        "circle-radius": ["step", ["get", "point_count"], 14, 25, 17, 200, 21],
      },
    },
    {
      id: "buendel-zahl",
      type: "symbol",
      source: "orte",
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["to-string", ["get", "point_count"]],
        "text-font": SCHRIFT,
        "text-size": 13,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "#1b241f" },
    },
    {
      id: "gewaehlt-ring",
      type: "circle",
      source: "gewaehlt",
      paint: {
        "circle-radius": ["case", ["has", "art"], 19, 8],
        "circle-color": ["case", ["has", "art"], "#ffd200", "#1769e0"],
        "circle-stroke-color": ["case", ["has", "art"], "#1b241f", "#fff"],
        "circle-stroke-width": ["case", ["has", "art"], 1.5, 3],
      },
    },
    {
      id: "orte",
      type: "symbol",
      source: "orte",
      filter: ["!", ["has", "point_count"]],
      layout: {
        "icon-image": ["get", "art"],
        "icon-allow-overlap": true,
        "text-field": ["step", ["zoom"], "", 13, ["get", "name"]],
        "text-font": SCHRIFT,
        "text-size": 13,
        "text-anchor": "top",
        "text-offset": [0, 1.1],
        "text-max-width": 9,
        "text-optional": true,
      },
      paint: { "text-color": "#1b241f", "text-halo-color": "#fffdf7", "text-halo-width": 1.8 },
    },
    {
      id: "gewaehlt",
      type: "symbol",
      source: "gewaehlt",
      filter: ["has", "art"],
      layout: { "icon-image": ["get", "art"], "icon-allow-overlap": true },
    },
  ],
};

async function ladeSymbole(karte: MapLibre) {
  await Promise.all(
    Object.entries(SYMBOL).map(async ([art, quelle]) => {
      const bild = new Image(78, 78);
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

export function umkreisRahmen(mitte: Mitte, km: number) {
  return kreis(mitte, km).geometry.coordinates[0].reduce(
    (b, p) => b.extend(p as [number, number]),
    new LngLatBounds(),
  );
}

type Props = {
  orte: Ort[];
  /** Ein Ort mit Symbol oder eine Stelle aus der Suche */
  gewaehlt?: { lon: number; lat: number; art?: string };
  umkreis?: { mitte: Mitte; km: number };
  grundkarte: Grundkarte;
  wege: boolean;
  tour: number[][];
  onWaehle: (ort: Ort) => void;
  onBereit: (karte: MapLibre) => void;
};

export function Karte(p: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [karte, setKarte] = useState<MapLibre>();
  const [fehler, setFehler] = useState(false);
  const aktuell = useRef(p);
  aktuell.current = p;

  useEffect(() => {
    try {
      const m = new MapLibre({
        container: box.current!,
        style: STIL,
        bounds: SCHWEIZ,
        fitBoundsOptions: { padding: rand(12) },
        maxBounds: [-4, 40, 20, 53.5],
        maxZoom: 19,
        locale: DEUTSCH,
      });
      m.addControl(new NavigationControl(), "top-right");
      m.addControl(new GeolocateControl({ trackUserLocation: true }), "top-right");
      m.addControl(new ScaleControl(), "bottom-right");

      m.once("style.load", () => {
        ladeSymbole(m).then(
          () => {
            setKarte(m);
            aktuell.current.onBereit(m);
          },
          (e) => console.error("Symbole", e),
        );
      });

      // Etwas Spielraum um den Finger, die Symbole sind nur 26 Pixel gross.
      const treffer = ({ x, y }: { x: number; y: number }, r: number) =>
        m.getLayer("orte") &&
        m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ["orte", "buendel"] })[0];
      m.on("click", async (e) => {
        const f = treffer(e.point, 8);
        if (!f) return;
        if (f.properties.cluster && f.geometry.type === "Point") {
          const zoom = await m.getSource<GeoJSONSource>("orte")!.getClusterExpansionZoom(f.properties.cluster_id);
          m.easeTo({ center: f.geometry.coordinates as [number, number], zoom });
        } else {
          const ort = ortMitNummer(f.properties.nr);
          if (ort) aktuell.current.onWaehle(ort);
        }
      });
      m.on("mousemove", (e) => {
        m.getCanvas().style.cursor = treffer(e.point, 2) ? "pointer" : "";
      });
      return () => {
        setKarte(undefined);
        m.remove();
      };
    } catch (e) {
      console.error("Karte", e);
      setFehler(true);
    }
  }, []);

  useEffect(() => {
    for (const id of Object.keys(GRUNDKARTEN)) {
      karte?.setLayoutProperty(id, "visibility", id === p.grundkarte ? "visible" : "none");
    }
    karte?.setLayoutProperty("wege", "visibility", p.wege ? "visible" : "none");
  }, [karte, p.grundkarte, p.wege]);

  useEffect(() => {
    karte?.getSource<GeoJSONSource>("orte")?.setData({
      type: "FeatureCollection",
      features: p.orte.map((o) => ({
        type: "Feature",
        properties: { nr: o.nr, art: o.art, name: o.name ?? "" },
        geometry: { type: "Point", coordinates: [o.lon, o.lat] },
      })),
    });
  }, [karte, p.orte]);

  useEffect(() => {
    karte
      ?.getSource<GeoJSONSource>("tour")
      ?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: p.tour } });
  }, [karte, p.tour]);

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
            properties: g.art ? { art: g.art } : {},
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
