import { imAdvent } from "./advent";
import { ladeDatei } from "./laden";
import type { Land } from "./land";

export type Datei = "orte" | "wasser" | "wirtschaft" | "unterkunft" | "militaer" | "advent";

type ArtInfo = { name: string; farbe: string; datei: Datei };

// \u00ad ist ein weiches Trennzeichen, damit lange Wörter in zwei Spalten passen.
export const ARTEN = {
  burg: { name: "Burgen und Schlösser", farbe: "#b93815", datei: "orte" },
  ruine: { name: "Ruinen und Fundstellen", farbe: "#85633b", datei: "orte" },
  lost: { name: "Lost Places", farbe: "#3b3346", datei: "orte" },
  denkmal: { name: "Denkmäler", farbe: "#7c3aed", datei: "orte" },
  aussicht: { name: "Aussichts\u00adpunkte", farbe: "#0b7f73", datei: "orte" },
  huette: { name: "Hütten", farbe: "#9c5700", datei: "orte" },
  museum: { name: "Museen", farbe: "#1a5fe0", datei: "orte" },
  kirche: { name: "Kirchen und Klöster", farbe: "#8a6500", datei: "orte" },
  staat: { name: "Staat und Rathäuser", farbe: "#9d2458", datei: "orte" },
  erlebnis: { name: "Erlebnisse", farbe: "#d01c78", datei: "orte" },
  natur: { name: "Seen und Wasserfälle", farbe: "#0a8039", datei: "orte" },
  ski: { name: "Skigebiete", farbe: "#41589c", datei: "orte" },
  advent: { name: "Christkindl\u00admärkte", farbe: "#c8102e", datei: "advent" },
  wirtschaft: { name: "Wirtschaften und Cafés", farbe: "#c25200", datei: "wirtschaft" },
  unterkunft: { name: "Übernachten", farbe: "#5b5bd6", datei: "unterkunft" },
  wasser: { name: "Trinkwasser", farbe: "#0274ab", datei: "wasser" },
  bunker: { name: "Bunker", farbe: "#3f4a3c", datei: "militaer" },
  sperre: { name: "Panzer\u00adsperren", farbe: "#59682f", datei: "militaer" },
  kriegsdenkmal: { name: "Kriegs\u00addenkmäler", farbe: "#7f1d1d", datei: "militaer" },
  schlacht: { name: "Schlachtorte", farbe: "#b3123b", datei: "militaer" },
} as const satisfies Record<string, ArtInfo>;

export type Art = keyof typeof ARTEN;

/** Die Christkindlmärkte gehören nur im Advent dazu. */
export const ALLE_ARTEN = (Object.keys(ARTEN) as Art[]).filter((a) => a !== "advent" || imAdvent());
export const MILITAER = ALLE_ARTEN.filter((a) => ARTEN[a].datei === "militaer");
export const ALLTAG = ALLE_ARTEN.filter((a) => ARTEN[a].datei !== "militaer");

/** Gegenstück zu `Ort` in `crates/data/src/osm.rs` */
export type Ort = {
  /** Bleibt gleich, wenn die Orte neu geholt werden */
  id: string;
  art: Art;
  lon: number;
  lat: number;
  typ: string;
  name?: string;
  /** Kürzel wie «FR» */
  kanton?: string;
  /** Von Hand gewählter Höhepunkt des Kantons */
  tipp?: true;
  wiki?: string;
  /** Name einer Bilddatei bei Wikimedia Commons, vom Ort selbst oder gleich daneben */
  bild?: string;
  /** In wie vielen Sprachen es einen Artikel gibt */
  rang?: number;
  text?: string;
  info?: string;
  web?: string;
  pdf?: string;
  zugang?: "öffentlich" | "nur von aussen" | "mit Bewilligung" | "privat" | "zurückgebaut" | "unbekannt";
  offen?: string;
  hoehe?: number;
  jahr?: string;
  /** Wann ein Christkindlmarkt offen ist, wie «2026-11-13/2026-12-23» */
  dauer?: string;
  /** Angaben der Stadt Wien stecken mit drin. */
  quelle?: "wien";
  /** Nummer im Inventar der Kampf- und Führungsbauten, die Texte dazu lädt `Anlagenblatt` */
  anlage?: string;
  /** Soll laut Inventar ganz erhalten bleiben */
  erhalten?: true;
};

export type Daten = { stand: string; orte: Ort[] };

/** Sucht den Namen rund um die Stelle, dann zeigt Google auch Fotos und Bewertungen. Ohne Namen gilt die Stelle. */
export const googleMaps = ({ name, lon, lat }: Pick<Ort, "name" | "lon" | "lat">) =>
  name
    ? `https://www.google.com/maps/search/${encodeURIComponent(name)}/@${lat},${lon},17z`
    : `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

export const hatText = (o: Ort) => Boolean(o.wiki || o.text || o.pdf || o.anlage || (o.info && o.info.length > 80));

const register = new Map<string, Ort>();

export const ortMitKennung = (id: string) => register.get(id);

/** Gemerkte Orte kennen, auch wenn ihre Datei nicht geladen ist */
export const macheBekannt = (orte: Ort[]) => {
  for (const ort of orte) if (!register.has(ort.id)) register.set(ort.id, ort);
};

export const ladeOrte = (land: Land, datei: Datei) =>
  ladeDatei<Daten>(land, datei, (daten) => {
    for (const ort of daten.orte) register.set(ort.id, ort);
    return daten;
  });

const svg = import.meta.glob<string>("./symbole/*.svg", { query: "?raw", import: "default", eager: true });

/** Ein Bild pro Art, gezeichnet mit ihrer Farbe und ihrem Zeichen */
const jeArt = (zeichne: (farbe: string, zeichen: string) => string) =>
  Object.fromEntries(
    // Gemerkte Märkte brauchen ihr Zeichen das ganze Jahr.
    (Object.keys(ARTEN) as Art[]).map((art) => {
      const zeichen = svg[`./symbole/${art}.svg`].replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
      return [art, `data:image/svg+xml,${encodeURIComponent(zeichne(ARTEN[art].farbe, zeichen))}`];
    }),
  ) as Record<Art, string>;

/** Weisses Zeichen auf farbigem Kreis, für die Listen */
export const SYMBOL = jeArt(
  (farbe, zeichen) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="78" height="78" viewBox="0 0 26 26">` +
    `<circle cx="13" cy="13" r="12" fill="${farbe}" stroke="#fff" stroke-width="1.8"/>` +
    `<g fill="#fff" transform="translate(5.5 5.5)">${zeichen}</g></svg>`,
);

/** Breite und Höhe der Nadel. Die Spitze liegt 4 Pixel über dem unteren Rand, darunter ist Platz für den Schatten. */
export const NADEL_MASS = [40, 46] as const;

/** Eine Nadel für die Karte, mit Schatten, damit sie sich von der Landeskarte abhebt */
const zeichneNadel = (farbe: string, zeichen: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="138" viewBox="0 0 40 46">` +
  `<filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.6" flood-opacity=".45"/></filter>` +
  `<path filter="url(#s)" d="M20 42c-1.5-4.5-4.5-7-8-9.3A15 15 0 1 1 28 32.7c-3.5 2.3-6.5 4.8-8 9.3Z" ` +
  `fill="${farbe}" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>` +
  `<g fill="#fff" transform="translate(11 11) scale(1.2)">${zeichen}</g></svg>`;

export const NADEL = jeArt(zeichneNadel);
/** Nadel ohne Zeichen, dort steht die Nummer des Halts. */
export const leereNadel = (farbe: string) => `data:image/svg+xml,${encodeURIComponent(zeichneNadel(farbe, ""))}`;
