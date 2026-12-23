import {
  GeolocateControl,
  LngLatBounds,
  Map as MapLibre,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { useEffect, useRef, useState } from "react";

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

/** Rand um einen Ausschnitt. Auf breiten Bildschirmen liegt links die Tourenkarte über der Karte (siehe style.css). */
function rand(abstand: number) {
  const breit = window.matchMedia("(min-width: 720px)").matches;
  return { top: abstand, bottom: abstand, right: abstand, left: abstand + (breit ? 352 : 0) };
}

function stil(linie: number[][]): StyleSpecification {
  return {
    version: 8,
    sources: {
      landeskarte: {
        type: "raster",
        tiles: [
          "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg",
        ],
        // Auf scharfen Bildschirmen die nächstfeinere Kachel nehmen, sonst wirkt die Karte verwaschen.
        tileSize: window.devicePixelRatio >= 1.5 ? 128 : 256,
        maxzoom: 19,
        bounds: [5.14, 45.4, 11.48, 48.23],
        attribution: '© <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>',
      },
      tour: {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: linie } },
        attribution:
          'Weg © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: "landeskarte", type: "raster", source: "landeskarte" },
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
    ],
  };
}

export function Karte({ linie, zeigeTour }: { linie: number[][]; zeigeTour: number }) {
  const box = useRef<HTMLDivElement>(null);
  const karte = useRef<MapLibre>(undefined);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    try {
      const m = new MapLibre({
        container: box.current!,
        style: stil(linie),
        bounds: SCHWEIZ,
        fitBoundsOptions: { padding: rand(12) },
        maxBounds: [-4, 40, 20, 53.5],
        maxZoom: 19,
        locale: DEUTSCH,
      });
      m.addControl(new NavigationControl(), "top-right");
      m.addControl(new GeolocateControl({ trackUserLocation: true }), "top-right");
      m.addControl(new ScaleControl(), "bottom-right");
      karte.current = m;
      return () => m.remove();
    } catch (e) {
      console.error("Karte", e);
      setFehler(true);
    }
  }, [linie]);

  useEffect(() => {
    if (!zeigeTour) return;
    const rahmen = linie.reduce((b, p) => b.extend(p as [number, number]), new LngLatBounds());
    karte.current?.fitBounds(rahmen, { padding: rand(56) });
  }, [zeigeTour, linie]);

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
