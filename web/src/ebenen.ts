import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { HIER, LAND } from "./land";

type Karte = { name: string; hinweis?: string; adresse: string; maxzoom: number; minzoom?: number; attribution: string; fein?: boolean };

const link = (name: string, adresse: string) => `<a href="${adresse}" target="_blank" rel="noopener">${name}</a>`;
export const OSM = `© ${link("OpenStreetMap", "https://www.openstreetmap.org/copyright")}`;
export const SWISSTOPO = `© ${link("swisstopo", "https://www.swisstopo.admin.ch/")}`;
const BASEMAP = `Datenquelle: ${link("basemap.at", "https://basemap.at/")}`;
const WAYMARKED = `Wegmarkierungen: © ${link("Waymarked Trails", "https://hiking.waymarkedtrails.org/")}`;

/** Karten und Ebenen vom Bund. Ohne Schrägstrich im Pfad gibt es sie nur als Kartendienst (WMS). */
const bund = (k: { name: string; hinweis?: string; pfad: string; typ?: string; maxzoom: number; minzoom?: number }): Karte => ({
  ...k,
  adresse: k.pfad.includes("/")
    ? `https://wmts.geo.admin.ch/1.0.0/${k.pfad}/3857/{z}/{x}/{y}.${k.typ ?? "png"}`
    : `https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${k.pfad}&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=512&HEIGHT=512&FORMAT=image/png&TRANSPARENT=true`,
  attribution: SWISSTOPO,
  // Auf scharfen Bildschirmen die nächstfeinere Kachel nehmen, sonst wirkt die Karte verwaschen.
  fein: true,
});
const basemap = (name: string, pfad: string, maxzoom: number): Karte => ({
  name,
  adresse: `https://mapsneu.wien.gv.at/basemap/${pfad}/google3857/{z}/{y}/{x}.jpeg`,
  maxzoom,
  attribution: BASEMAP,
});

const SCHWEIZER_KARTEN = {
  landeskarte: bund({ name: "Landeskarte", pfad: "ch.swisstopo.pixelkarte-farbe/default/current", typ: "jpeg", maxzoom: 19 }),
  winterkarte: bund({ name: "Winterkarte", pfad: "ch.swisstopo.pixelkarte-farbe-winter/default/current", typ: "jpeg", maxzoom: 19 }),
  luftbild: bund({ name: "Luftbild", pfad: "ch.swisstopo.swissimage/default/current", typ: "jpeg", maxzoom: 20 }),
  relief: bund({ name: "Geländerelief", pfad: "ch.swisstopo.swissalti3d-reliefschattierung/default/current", maxzoom: 18 }),
  dufour: bund({ name: "Dufourkarte (19. Jh.)", pfad: "ch.swisstopo.hiks-dufour/default/current", maxzoom: 18 }),
  siegfried: bund({ name: "Siegfriedkarte (bis 1949)", pfad: "ch.swisstopo.hiks-siegfried/default/1949", maxzoom: 17 }),
};

export type Grundkarte = keyof typeof SCHWEIZER_KARTEN;

/** Gleiche Kennungen wie in der Schweiz, damit die Wahl beim Wechsel des Landes bleibt. */
const OESTERREICHER_KARTEN: Partial<Record<Grundkarte, Karte>> = {
  // Diese Kacheln haben schon die doppelte Auflösung.
  landeskarte: basemap("Karte von basemap.at", "bmaphidpi/normal", 19),
  luftbild: { ...basemap("Luftbild", "bmaporthofoto30cm/normal", 19), fein: true },
  relief: { ...basemap("Geländerelief", "bmapgelaende/grau", 17), fein: true },
};

export const GRUNDKARTEN: Partial<Record<Grundkarte, Karte>> = LAND === "at" ? OESTERREICHER_KARTEN : SCHWEIZER_KARTEN;

/** Ebenen über der Grundkarte */
const SCHWEIZER_EBENEN = {
  neigung: bund({
    name: "Steile Hänge",
    hinweis: "ab 30°, wichtig bei Lawinengefahr",
    pfad: "ch.swisstopo.hangneigung-ueber_30/default/current",
    maxzoom: 17,
  }),
  ivs: bund({
    name: "Historische Wege",
    hinweis: "von nationaler Bedeutung",
    pfad: "ch.astra.ivs-nat/default/current",
    maxzoom: 18,
  }),
  // Weiter weg überdecken die Wanderwege die ganze Karte.
  wege: bund({
    name: "Alle Wanderwege",
    hinweis: "nur nah; gelb Wander-, rot Berg-, blau Alpinwanderweg",
    pfad: "ch.swisstopo.swisstlm3d-wanderwege/default/current",
    maxzoom: 18,
    minzoom: 10,
  }),
  haltestellen: bund({ name: "Haltestellen", hinweis: "nur nah", pfad: "ch.bav.haltestellen-oev/default/current", maxzoom: 18, minzoom: 12 }),
  winterwege: bund({ name: "Winterwanderwege", pfad: "ch.astra.winterwanderwege/default/current", maxzoom: 17 }),
  schneeschuh: bund({ name: "Schneeschuhwege", pfad: "ch.astra.schneeschuhwanderwege/default/current", maxzoom: 17 }),
  lifte: bund({ name: "Skilifte und Bahnen", pfad: "ch.swisstopo.bahnen-winter/default/current", maxzoom: 18 }),
  ruhezonen: bund({
    name: "Wildruhezonen",
    hinweis: "im Winter oft gesperrt",
    pfad: "ch.bafu.wrz-wildruhezonen_portal/default/current",
    maxzoom: 18,
  }),
  schiessen: bund({ name: "Schiessplätze", hinweis: "Gefahrenzonen der Armee", pfad: "ch.vbs.schiessanzeigen/default/current", maxzoom: 18 }),
  // Diese Ebene gibt es nur als Kartendienst (WMS).
  sperrungen: bund({ name: "Gesperrte Wanderwege", pfad: "ch.astra.wanderland-sperrungen_umleitungen", maxzoom: 19 }),
};

const OESTERREICHER_EBENEN: Partial<Record<keyof typeof SCHWEIZER_EBENEN, Karte>> = {
  wege: {
    name: "Alle Wanderwege",
    hinweis: "nur nah; Wegmarkierungen aus OpenStreetMap",
    adresse: "https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png",
    maxzoom: 18,
    minzoom: 10,
    attribution: WAYMARKED,
  },
  lifte: {
    name: "Pisten und Loipen",
    adresse: "https://tile.waymarkedtrails.org/slopes/{z}/{x}/{y}.png",
    maxzoom: 18,
    attribution: WAYMARKED,
  },
};

const DARUEBER: typeof OESTERREICHER_EBENEN = LAND === "at" ? OESTERREICHER_EBENEN : SCHWEIZER_EBENEN;

/** `routen` und das Netz in Wien zeichnet die App selbst, damit man sie antippen kann. */
export type Ebene = "routen" | "ubahn" | "bahnen" | keyof typeof SCHWEIZER_EBENEN;
export const EBENEN: Partial<Record<Ebene, { name: string; hinweis?: string }>> = {
  routen: { name: "Wanderrouten" },
  ...(LAND === "at" && {
    ubahn: { name: "U-Bahn", hinweis: "Tippe auf eine Station" },
    bahnen: { name: "S-Bahn und Strassenbahn", hinweis: "Strassenbahnen erst aus der Nähe" },
  }),
  ...DARUEBER,
};
/** Auch die Ebenen des anderen Landes. Nach einem Abstecher dorthin soll die Auswahl noch stimmen. */
export const BEKANNTE_EBENEN: Ebene[] = ["routen", "ubahn", "bahnen", ...(Object.keys(SCHWEIZER_EBENEN) as Ebene[])];
export const ALLE_EBENEN = Object.keys(EBENEN) as Ebene[];
/** Darunter kommt der Boden der Spiel-Karte. */
export const UNTERSTE_EBENE = Object.keys(DARUEBER)[0];

/** Reihenfolge im Menü */
export const GRUPPEN = Object.entries({
  Wien: ["ubahn", "bahnen"],
  Wege: ["routen", "wege", "haltestellen", "ivs"],
  "Vorsicht und Rücksicht": ["sperrungen", "schiessen", "neigung", "ruhezonen"],
  Winter: ["winterwege", "schneeschuh", "lifte"],
} satisfies Record<string, Ebene[]>)
  .map(([gruppe, ids]) => ({ gruppe, ebenen: (ids as Ebene[]).filter((id) => EBENEN[id]) }))
  .filter((g) => g.ebenen.length);

/** Adresse einer einzelnen Kachel einer Grundkarte */
export const kachelAdresse = (karte: Grundkarte, stufe: number, spalte: number, zeile: number) =>
  GRUNDKARTEN[karte]!.adresse
    .replace("{z}", String(stufe))
    .replace("{x}", String(spalte))
    .replace("{y}", String(zeile));

const [west, sued, ost, nord] = HIER.rahmen;
// Die Karten vom Bund reichen über die Grenze hinaus, basemap.at nicht.
const REICHWEITE: [number, number, number, number] = LAND === "at" ? HIER.rahmen : [west - 0.76, sued - 0.4, ost + 0.93, nord + 0.38];
const RASTER = Object.entries({ ...GRUNDKARTEN, ...DARUEBER });

export const RASTER_QUELLEN: Record<string, SourceSpecification> = Object.fromEntries(
  RASTER.map(([id, { adresse, maxzoom, attribution, fein }]) => [
    id,
    {
      type: "raster",
      tiles: [adresse],
      tileSize: fein && window.devicePixelRatio >= 1.5 ? 128 : 256,
      maxzoom,
      bounds: REICHWEITE,
      attribution,
    },
  ]),
);

/** Ausgeblendete Ebenen laden keine Kacheln. */
export const RASTER_EBENEN: LayerSpecification[] = RASTER.map(([id, { minzoom }]) => ({
  id,
  type: "raster",
  source: id,
  layout: { visibility: "none" },
  // Halb durchsichtig, damit die Karte darunter lesbar bleibt
  ...((id === "neigung" || id === "ruhezonen" || id === "schiessen") && { paint: { "raster-opacity": 0.6 } }),
  ...(minzoom && { minzoom }),
}));
