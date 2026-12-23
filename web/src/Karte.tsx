import {
  type ExpressionSpecification,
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
import type { Idee } from "./ausflug";
import type { Besuche } from "./besucht";
import { type Ort, ortMitKennung, SYMBOL } from "./orte";
import umriss from "./schweiz.json";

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

/** Ausserhalb der Schweiz hat die Karte nur auf Übersichten nichts zu bieten. Nah an der Grenze braucht es das Ausland. */
const NUR_UEBERSICHT = ["interpolate", ["linear"], ["zoom"], 9, 1, 10.5, 0] as ExpressionSpecification;

const STIL: StyleSpecification = {
  version: 8,
  sources: {
    ...RASTER_QUELLEN,
    // Alles ausser der Schweiz, damit sie auf der Übersicht als Insel dasteht
    ausland: {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [[[-40, 25], [60, 25], [60, 65], [-40, 65], [-40, 25]], umriss] },
      },
    },
    grenze: {
      type: "geojson",
      data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: umriss } },
    },
    tour: { type: "geojson", data: LEER },
    ausflug: { type: "geojson", data: LEER },
    besucht: { type: "geojson", data: LEER },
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
    { id: "hintergrund", type: "background" },
    ...RASTER_EBENEN,
    { id: "ausland", type: "fill", source: "ausland", paint: { "fill-opacity": NUR_UEBERSICHT, "fill-antialias": false } },
    {
      id: "grenze",
      type: "line",
      source: "grenze",
      layout: { "line-join": "round" },
      paint: { "line-width": 1.5, "line-opacity": NUR_UEBERSICHT },
    },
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
      paint: { "text-halo-width": 1.8 },
    },
    {
      id: "besucht",
      type: "symbol",
      source: "besucht",
      layout: { "icon-image": ["get", "art"], "icon-allow-overlap": true },
    },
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
      // Gestrichelt, weil es Luftlinien sind und keine Wege
      paint: { "line-color": ["get", "farbe"], "line-width": 3, "line-dasharray": [2, 1.5] },
    },
    {
      id: "ausflug",
      type: "circle",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 14,
        "circle-color": ["get", "farbe"],
        "circle-stroke-color": "#fff",
        "circle-stroke-width": 2.5,
      },
    },
    {
      id: "ausflug-zahl",
      type: "symbol",
      source: "ausflug",
      filter: ["==", ["geometry-type"], "Point"],
      layout: {
        "text-field": ["to-string", ["get", "nummer"]],
        "text-font": SCHRIFT,
        "text-size": 14,
        "text-allow-overlap": true,
      },
      paint: { "text-color": "#fff" },
    },
    {
      id: "gewaehlt",
      type: "symbol",
      source: "gewaehlt",
      filter: ["has", "art"],
      layout: { "icon-image": ["get", "art"], "icon-allow-overlap": true },
    },
    {
      id: "besucht-haken",
      type: "symbol",
      source: "besucht",
      layout: { "icon-image": "haken", "icon-offset": [10, -10], "icon-allow-overlap": true },
    },
  ],
};

/** Tag eins und zwei eines Ausflugs, gleich wie `.nummer` in style.css */
const TAGESFARBEN = ["#245b46", "#1d4ed8"];

const HAKEN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="78" height="78" viewBox="0 0 26 26"><circle cx="13" cy="13" r="8" ' +
  'fill="#15803d" stroke="#fff" stroke-width="2"/><path d="m9.5 13.2 2.5 2.5 4.6-5" fill="none" stroke="#fff" ' +
  'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Karten in Schwarz auf Weiss lassen sich umkehren, Fotos und alte Karten werden nur etwas dunkler. */
function faerbe(karte: MapLibre, dunkel: boolean) {
  const flaeche = dunkel ? "#121815" : "#e8ecec";
  const papier = dunkel ? "#161d19" : "#fffdf7";
  const tinte = dunkel ? "#eef2ec" : "#1b241f";
  const wald = dunkel ? "#7fc7a5" : "#245b46";
  karte.setPaintProperty("hintergrund", "background-color", flaeche);
  karte.setPaintProperty("ausland", "fill-color", flaeche);
  karte.setPaintProperty("grenze", "line-color", wald);
  karte.setPaintProperty("landeskarte", "raster-brightness-min", dunkel ? 0.95 : 0);
  karte.setPaintProperty("landeskarte", "raster-brightness-max", dunkel ? 0.1 : 1);
  karte.setPaintProperty("landeskarte", "raster-hue-rotate", dunkel ? 180 : 0);
  karte.setPaintProperty("landeskarte", "raster-saturation", dunkel ? -0.15 : 0);
  for (const id of ["luftbild", "dufour", "siegfried"]) {
    karte.setPaintProperty(id, "raster-brightness-max", dunkel ? 0.75 : 1);
  }
  karte.setPaintProperty("buendel", "circle-color", papier);
  karte.setPaintProperty("buendel", "circle-stroke-color", wald);
  karte.setPaintProperty("buendel-zahl", "text-color", tinte);
  karte.setPaintProperty("orte", "text-color", tinte);
  karte.setPaintProperty("orte", "text-halo-color", papier);
}

async function ladeSymbole(karte: MapLibre) {
  const haken = `data:image/svg+xml,${encodeURIComponent(HAKEN)}`;
  await Promise.all(
    Object.entries({ ...SYMBOL, haken }).map(async ([art, quelle]) => {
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
  gewaehlt?: { lon: number; lat: number; art?: string };
  umkreis?: { mitte: Mitte; km: number };
  grundkarte: Grundkarte;
  wege: boolean;
  tour: number[][];
  ausflug?: Idee;
  besuche: Besuche;
  dunkel: boolean;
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
        maxBounds: [1, 43, 15.5, 50.5],
        maxZoom: 19,
        locale: DEUTSCH,
      });
      // Weiter weg als die ganze Schweiz gibt es nichts zu sehen.
      const grenzeZoom = () => {
        const zoom = m.cameraForBounds(SCHWEIZ, { padding: rand(12) })?.zoom;
        if (zoom) m.setMinZoom(zoom - 0.5);
      };
      grenzeZoom();
      m.on("resize", grenzeZoom);
      m.addControl(new NavigationControl(), "top-right");
      m.addControl(new GeolocateControl({ trackUserLocation: true }), "top-right");
      m.addControl(new ScaleControl(), "bottom-right");

      m.once("style.load", () => {
        faerbe(m, aktuell.current.dunkel);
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
        m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], {
          layers: ["ausflug", "besucht", "orte", "buendel"],
        })[0];
      m.on("click", async (e) => {
        const f = treffer(e.point, 8);
        if (!f) return;
        if (f.properties.cluster && f.geometry.type === "Point") {
          const zoom = await m.getSource<GeoJSONSource>("orte")!.getClusterExpansionZoom(f.properties.cluster_id);
          m.easeTo({ center: f.geometry.coordinates as [number, number], zoom });
        } else {
          const { id } = f.properties;
          const ort = ortMitKennung(id) ?? aktuell.current.besuche[id]?.ort;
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
        properties: { id: o.id, art: o.art, name: o.name ?? "" },
        geometry: { type: "Point", coordinates: [o.lon, o.lat] },
      })),
    });
  }, [karte, p.orte]);

  useEffect(() => {
    if (karte) faerbe(karte, p.dunkel);
  }, [karte, p.dunkel]);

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
            properties: { farbe },
            geometry: { type: "LineString" as const, coordinates: tag.map((o) => [o.lon, o.lat]) },
          },
          ...tag.map((o) => ({
            type: "Feature" as const,
            properties: { id: o.id, farbe, nummer: ++nummer },
            geometry: { type: "Point" as const, coordinates: [o.lon, o.lat] },
          })),
        ];
      }),
    });
  }, [karte, p.ausflug]);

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
