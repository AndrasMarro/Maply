import type { LayerSpecification, SourceSpecification } from "maplibre-gl";

export const GRUNDKARTEN = {
  landeskarte: { name: "Landeskarte", pfad: "ch.swisstopo.pixelkarte-farbe/default/current", typ: "jpeg", maxzoom: 19 },
  winterkarte: { name: "Winterkarte", pfad: "ch.swisstopo.pixelkarte-farbe-winter/default/current", typ: "jpeg", maxzoom: 19 },
  luftbild: { name: "Luftbild", pfad: "ch.swisstopo.swissimage/default/current", typ: "jpeg", maxzoom: 20 },
  dufour: { name: "Dufourkarte (19. Jh.)", pfad: "ch.swisstopo.hiks-dufour/default/current", typ: "png", maxzoom: 18 },
  siegfried: { name: "Siegfriedkarte (bis 1949)", pfad: "ch.swisstopo.hiks-siegfried/default/1949", typ: "png", maxzoom: 17 },
} as const;

export type Grundkarte = keyof typeof GRUNDKARTEN;

/** Ebenen über der Grundkarte */
const DARUEBER = {
  wege: { name: "Alle Wanderwege (nah)", pfad: "ch.swisstopo.swisstlm3d-wanderwege/default/current", typ: "png", maxzoom: 18 },
  winterwege: { name: "Winterwanderwege", pfad: "ch.astra.winterwanderwege/default/current", typ: "png", maxzoom: 17 },
  schneeschuh: { name: "Schneeschuhwege", pfad: "ch.astra.schneeschuhwanderwege/default/current", typ: "png", maxzoom: 17 },
  lifte: { name: "Skilifte und Bahnen", pfad: "ch.swisstopo.bahnen-winter/default/current", typ: "png", maxzoom: 18 },
} as const;

/** `routen` zeichnet die App selbst, damit man sie antippen kann. */
export const EBENEN = {
  routen: "Wanderrouten",
  ...(Object.fromEntries(Object.entries(DARUEBER).map(([id, e]) => [id, e.name])) as Record<keyof typeof DARUEBER, string>),
};
export type Ebene = keyof typeof EBENEN;
export const ALLE_EBENEN = Object.keys(EBENEN) as Ebene[];

function quelle({ pfad, typ, maxzoom }: { pfad: string; typ: string; maxzoom: number }): SourceSpecification {
  return {
    type: "raster",
    tiles: [`https://wmts.geo.admin.ch/1.0.0/${pfad}/3857/{z}/{x}/{y}.${typ}`],
    // Auf scharfen Bildschirmen die nächstfeinere Kachel nehmen, sonst wirkt die Karte verwaschen.
    tileSize: window.devicePixelRatio >= 1.5 ? 128 : 256,
    maxzoom,
    bounds: [5.14, 45.4, 11.48, 48.23],
    attribution: '© <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>',
  };
}

export const RASTER_QUELLEN: Record<string, SourceSpecification> = {
  ...Object.fromEntries(Object.entries({ ...GRUNDKARTEN, ...DARUEBER }).map(([id, k]) => [id, quelle(k)])),
};

/** Ausgeblendete Ebenen laden keine Kacheln. */
export const RASTER_EBENEN: LayerSpecification[] = Object.keys(RASTER_QUELLEN).map((id) => ({
  id,
  type: "raster",
  source: id,
  layout: { visibility: "none" },
  // Weiter weg überdecken die Wanderwege die ganze Karte.
  ...(id === "wege" && { minzoom: 10 }),
}));
