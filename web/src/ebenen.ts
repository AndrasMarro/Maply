import type { LayerSpecification, SourceSpecification } from "maplibre-gl";

export const GRUNDKARTEN = {
  landeskarte: { name: "Landeskarte", pfad: "ch.swisstopo.pixelkarte-farbe/default/current", typ: "jpeg", maxzoom: 19 },
  winterkarte: { name: "Winterkarte", pfad: "ch.swisstopo.pixelkarte-farbe-winter/default/current", typ: "jpeg", maxzoom: 19 },
  luftbild: { name: "Luftbild", pfad: "ch.swisstopo.swissimage/default/current", typ: "jpeg", maxzoom: 20 },
  relief: { name: "Geländerelief", pfad: "ch.swisstopo.swissalti3d-reliefschattierung/default/current", typ: "png", maxzoom: 18 },
  dufour: { name: "Dufourkarte (19. Jh.)", pfad: "ch.swisstopo.hiks-dufour/default/current", typ: "png", maxzoom: 18 },
  siegfried: { name: "Siegfriedkarte (bis 1949)", pfad: "ch.swisstopo.hiks-siegfried/default/1949", typ: "png", maxzoom: 17 },
} as const;

export type Grundkarte = keyof typeof GRUNDKARTEN;

type Angaben = { name: string; hinweis?: string; pfad: string; maxzoom: number; minzoom?: number };

/** Ebenen über der Grundkarte, alle vom Bund */
const DARUEBER = {
  neigung: {
    name: "Steile Hänge",
    hinweis: "ab 30°, wichtig bei Lawinengefahr",
    pfad: "ch.swisstopo.hangneigung-ueber_30/default/current",
    maxzoom: 17,
  },
  ivs: {
    name: "Historische Wege",
    hinweis: "von nationaler Bedeutung",
    pfad: "ch.astra.ivs-nat/default/current",
    maxzoom: 18,
  },
  // Weiter weg überdecken die Wanderwege die ganze Karte.
  wege: {
    name: "Alle Wanderwege",
    hinweis: "nur nah; gelb Wander-, rot Berg-, blau Alpinwanderweg",
    pfad: "ch.swisstopo.swisstlm3d-wanderwege/default/current",
    maxzoom: 18,
    minzoom: 10,
  },
  haltestellen: { name: "Haltestellen", hinweis: "nur nah", pfad: "ch.bav.haltestellen-oev/default/current", maxzoom: 18, minzoom: 12 },
  winterwege: { name: "Winterwanderwege", pfad: "ch.astra.winterwanderwege/default/current", maxzoom: 17 },
  schneeschuh: { name: "Schneeschuhwege", pfad: "ch.astra.schneeschuhwanderwege/default/current", maxzoom: 17 },
  lifte: { name: "Skilifte und Bahnen", pfad: "ch.swisstopo.bahnen-winter/default/current", maxzoom: 18 },
  ruhezonen: {
    name: "Wildruhezonen",
    hinweis: "im Winter oft gesperrt",
    pfad: "ch.bafu.wrz-wildruhezonen_portal/default/current",
    maxzoom: 18,
  },
  schiessen: { name: "Schiessplätze", hinweis: "Gefahrenzonen der Armee", pfad: "ch.vbs.schiessanzeigen/default/current", maxzoom: 18 },
  // Diese Ebene gibt es nur als Kartendienst (WMS).
  sperrungen: { name: "Gesperrte Wanderwege", pfad: "ch.astra.wanderland-sperrungen_umleitungen", maxzoom: 19 },
} satisfies Record<string, Angaben>;

/** `routen` zeichnet die App selbst, damit man sie antippen kann. */
export type Ebene = "routen" | keyof typeof DARUEBER;
export const EBENEN: Record<Ebene, { name: string; hinweis?: string }> = { routen: { name: "Wanderrouten" }, ...DARUEBER };
export const ALLE_EBENEN = Object.keys(EBENEN) as Ebene[];

/** Reihenfolge im Menü */
export const GRUPPEN: Record<string, Ebene[]> = {
  Wege: ["routen", "wege", "haltestellen", "ivs"],
  "Vorsicht und Rücksicht": ["sperrungen", "schiessen", "neigung", "ruhezonen"],
  Winter: ["winterwege", "schneeschuh", "lifte"],
};

const kacheln = (pfad: string, typ: string) =>
  pfad.includes("/")
    ? `https://wmts.geo.admin.ch/1.0.0/${pfad}/3857/{z}/{x}/{y}.${typ}`
    : `https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${pfad}&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=512&HEIGHT=512&FORMAT=image/png&TRANSPARENT=true`;

/** Adresse einer einzelnen Kachel einer Grundkarte */
export const kachelAdresse = (karte: Grundkarte, stufe: number, spalte: number, zeile: number) =>
  kacheln(GRUNDKARTEN[karte].pfad, GRUNDKARTEN[karte].typ)
    .replace("{z}", String(stufe))
    .replace("{x}", String(spalte))
    .replace("{y}", String(zeile));

function quelle({ pfad, typ = "png", maxzoom }: { pfad: string; typ?: string; maxzoom: number }): SourceSpecification {
  return {
    type: "raster",
    tiles: [kacheln(pfad, typ)],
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
  // Halb durchsichtig, damit die Karte darunter lesbar bleibt
  ...((id === "neigung" || id === "ruhezonen" || id === "schiessen") && { paint: { "raster-opacity": 0.6 } }),
  ...(id in DARUEBER && { minzoom: (DARUEBER as Record<string, Angaben>)[id].minzoom ?? 0 }),
}));
