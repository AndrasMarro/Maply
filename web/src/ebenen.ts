import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
import { LAENDER, type Land } from "./land";
import { zugeschnitten } from "./zuschnitt";

type Rahmen = [west: number, sued: number, ost: number, nord: number];
type Karte = {
  name: string;
  hinweis?: string;
  adresse: string;
  maxzoom: number;
  minzoom?: number;
  attribution: string;
  fein?: boolean;
  /** Alte Karten kommen von kleinen Diensten. Sie lassen sich ansehen, aber nicht für unterwegs speichern. */
  nurOnline?: boolean;
  /** Deckt nur diese Gegend ab, darunter bleibt die normale Karte. */
  nur?: Rahmen;
};

const link = (name: string, adresse: string) => `<a href="${adresse}" target="_blank" rel="noopener">${name}</a>`;
export const OSM = `© ${link("OpenStreetMap", "https://www.openstreetmap.org/copyright")}`;
const SWISSTOPO = `© ${link("swisstopo", "https://www.swisstopo.admin.ch/")}`;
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

export type Grundkarte = keyof typeof SCHWEIZER_KARTEN | "kataster" | "wien1938" | "wien1956";

const WIEN: Rahmen = [16.18, 48.11, 16.58, 48.33];
const wienVonOben = (jahr: number): Karte => ({
  name: `Wien ${jahr} (Luftbild)`,
  adresse: `https://mapsneu.wien.gv.at/wmts/lb${jahr}/grau/google3857/{z}/{y}/{x}.jpeg`,
  maxzoom: 19,
  attribution: `Luftbild ${jahr}: © ${link("Stadt Wien", "https://data.wien.gv.at/")}, CC BY 4.0`,
  nurOnline: true,
  nur: WIEN,
});

/** Gleiche Kennungen wie in der Schweiz, damit die Wahl auch jenseits der Grenze gilt. */
const OESTERREICHER_KARTEN: Partial<Record<Grundkarte, Karte>> = {
  // Diese Kacheln haben schon die doppelte Auflösung.
  landeskarte: basemap("Karte von basemap.at", "bmaphidpi/normal", 19),
  luftbild: { ...basemap("Luftbild", "bmaporthofoto30cm/normal", 19), fein: true },
  relief: { ...basemap("Geländerelief", "bmapgelaende/grau", 17), fein: true },
  dufour: {
    name: "Österreich um 1850",
    hinweis: "Übersicht aus Meyers Atlas, am schönsten von weitem",
    adresse: "https://warper.wmflabs.org/maps/tile/8062/{z}/{x}/{y}.png",
    maxzoom: 9,
    attribution: `Meyers Zeitungsatlas: ${link("Wikimedia Commons", "https://commons.wikimedia.org/wiki/File:Meyer%E2%80%98s_Zeitungsatlas_003_%E2%80%93_Oesterreich.jpg")}`,
    nurOnline: true,
  },
  kataster: {
    name: "Steiermark um 1825",
    hinweis: "Franziszeischer Kataster, von Hand gezeichnet",
    adresse:
      "https://gis.stmk.gv.at/image/services/OGD_RDATA/FranziszeischerKataster/ImageServer/WMSServer?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=FranziszeischerKataster&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=512&HEIGHT=512&FORMAT=image/png&TRANSPARENT=true",
    maxzoom: 18,
    attribution: `Kataster: © ${link("Land Steiermark", "https://data.steiermark.at/")}, CC BY 4.0`,
    nurOnline: true,
    nur: [13.54, 46.58, 16.23, 47.82],
  },
  wien1938: wienVonOben(1938),
  wien1956: wienVonOben(1956),
};

/** Liechtenstein steht auf den Karten vom Bund mit drauf. */
export const GRUNDKARTEN: Record<Land, Partial<Record<Grundkarte, Karte>>> = { ch: SCHWEIZER_KARTEN, at: OESTERREICHER_KARTEN, li: SCHWEIZER_KARTEN };
/** Diese beiden haben eigene Karten. */
const KARTENLAENDER = ["ch", "at"] as const;
type Kartenland = (typeof KARTENLAENDER)[number];
/** Was ein Land nicht hat, ersetzt dort die normale Karte. */
export const grundkarteIn = (land: Land, karte: Grundkarte): Grundkarte => (GRUNDKARTEN[land][karte] ? karte : "landeskarte");
/** Welche Karte sich für unterwegs speichern lässt */
export const speicherbareIn = (land: Land, karte: Grundkarte): Grundkarte =>
  GRUNDKARTEN[land][karte]?.nurOnline ? "landeskarte" : grundkarteIn(land, karte);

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

const DARUEBER: Record<Kartenland, typeof OESTERREICHER_EBENEN> = { ch: SCHWEIZER_EBENEN, at: OESTERREICHER_EBENEN };

/** `routen` und das Netz in Wien zeichnet die App selbst, damit man sie antippen kann. */
export type Ebene = "routen" | "ubahn" | "bahnen" | keyof typeof SCHWEIZER_EBENEN;
export const BEKANNTE_EBENEN: Ebene[] = ["routen", "ubahn", "bahnen", ...(Object.keys(SCHWEIZER_EBENEN) as Ebene[])];

type Angaben = { name: string; hinweis?: string };
const IN_DER_SCHWEIZ: Partial<Record<Ebene, Angaben>> = { routen: { name: "Wanderrouten" }, ...SCHWEIZER_EBENEN };
const EBENEN: Record<Land, Partial<Record<Ebene, Angaben>>> = {
  ch: IN_DER_SCHWEIZ,
  li: IN_DER_SCHWEIZ,
  at: {
    routen: { name: "Wanderrouten" },
    ubahn: { name: "U-Bahn", hinweis: "Tippe auf eine Station" },
    bahnen: { name: "S-Bahn und Strassenbahn", hinweis: "Strassenbahnen erst aus der Nähe" },
    ...OESTERREICHER_EBENEN,
  },
};

/** Reihenfolge im Menü */
const GRUPPEN = {
  Wien: ["ubahn", "bahnen"],
  Wege: ["routen", "wege", "haltestellen", "ivs"],
  "Vorsicht und Rücksicht": ["sperrungen", "schiessen", "neigung", "ruhezonen"],
  Winter: ["winterwege", "schneeschuh", "lifte"],
} satisfies Record<string, Ebene[]>;
export const gruppenIn = (land: Land) =>
  Object.entries(GRUPPEN)
    .map(([gruppe, ids]) => ({ gruppe, ebenen: ids.flatMap((id: Ebene) => (EBENEN[land][id] ? { id, ...EBENEN[land][id] } : [])) }))
    .filter((g) => g.ebenen.length);

/** Adresse einer einzelnen Kachel einer Grundkarte */
export const kachelAdresse = (land: Land, karte: Grundkarte, stufe: number, spalte: number, zeile: number) =>
  GRUNDKARTEN[land][karte]!.adresse
    .replace("{z}", String(stufe))
    .replace("{x}", String(spalte))
    .replace("{y}", String(zeile));

const [west, sued, ost, nord] = LAENDER.ch.rahmen;
/** Die Karten vom Bund reichen über die Grenze hinaus. */
const REICHWEITE = { ch: [west - 0.76, sued - 0.4, ost + 0.93, nord + 0.38], at: LAENDER.at.rahmen } satisfies Record<Kartenland, number[]>;

/** Name der Kartenebene für eine Grundkarte oder eine Ebene darüber */
export const raster = (land: Kartenland, id: Grundkarte | Ebene) => `${land}-${id}`;
/** Zuunterst die Grundkarten beider Länder, Österreich über der Schweiz */
const RASTER = [GRUNDKARTEN, DARUEBER].flatMap((karten) =>
  KARTENLAENDER.flatMap((land) => (Object.entries(karten[land]) as [Grundkarte | Ebene, Karte][]).map(([id, karte]) => ({ land, id, karte }))),
);
/** Darunter kommt der Boden der Spiel-Karte. */
export const UNTERSTE_EBENE = raster("ch", Object.keys(SCHWEIZER_EBENEN)[0] as Ebene);

export const RASTER_QUELLEN: Record<string, SourceSpecification> = Object.fromEntries(
  RASTER.map(({ land, id, karte: { adresse, maxzoom, attribution, fein, nur } }) => [
    raster(land, id),
    {
      type: "raster",
      // Kartendienste (WMS) liefern jenseits der Grenze schon Durchsichtiges.
      tiles: [land === "at" && adresse.includes("{x}") ? zugeschnitten(adresse) : adresse],
      tileSize: fein && window.devicePixelRatio >= 1.5 ? 128 : 256,
      maxzoom,
      bounds: nur ?? (REICHWEITE[land] as Rahmen),
      attribution,
    },
  ]),
);

/** Ausgeblendete Ebenen laden keine Kacheln. */
export const RASTER_EBENEN: LayerSpecification[] = RASTER.map(({ land, id, karte: { minzoom } }) => ({
  id: raster(land, id),
  type: "raster",
  source: raster(land, id),
  layout: { visibility: "none" },
  // Halb durchsichtig, damit die Karte darunter lesbar bleibt
  // Schwarz wird dunkelgrau, damit die Nadeln und ihre Namen vorn stehen
  ...(id === "landeskarte" && { paint: { "raster-brightness-min": 0.2 } }),
  ...((id === "neigung" || id === "ruhezonen" || id === "schiessen") && { paint: { "raster-opacity": 0.6 } }),
  ...(minzoom && { minzoom }),
}));
/** Welche Rasterebenen bei dieser Auswahl zu sehen sind */
export const sichtbareRaster = (karte: Grundkarte | undefined, ebenen: Ebene[]) =>
  new Set([
    ...(karte ? KARTENLAENDER.map((l) => raster(l, grundkarteIn(l, karte))) : []),
    ...(karte ? KARTENLAENDER.filter((l) => GRUNDKARTEN[l][karte]?.nur).map((l) => raster(l, "landeskarte")) : []),
    ...KARTENLAENDER.flatMap((l) => ebenen.map((e) => raster(l, e))),
  ]);
