import { imAdvent } from "./advent";
import { ladeDatei } from "./laden";
import type { Land } from "./land";

export type Datei = "orte" | "wasser" | "wirtschaft" | "unterkunft" | "militaer" | "advent";

type ArtInfo = { name: string; farbe: string; datei: Datei };

// \u00ad ist ein weiches Trennzeichen, damit lange Wörter in zwei Spalten passen.
export const ARTEN = {
  burg: { name: "Burgen und Schlösser", farbe: "#8a3b12", datei: "orte" },
  ruine: { name: "Ruinen und Fundstellen", farbe: "#6d5f4b", datei: "orte" },
  lost: { name: "Lost Places", farbe: "#37313f", datei: "orte" },
  denkmal: { name: "Denkmäler", farbe: "#6b3fa0", datei: "orte" },
  aussicht: { name: "Aussichts\u00adpunkte", farbe: "#0f766e", datei: "orte" },
  huette: { name: "Hütten", farbe: "#a84a06", datei: "orte" },
  museum: { name: "Museen", farbe: "#1d4ed8", datei: "orte" },
  kirche: { name: "Kirchen und Klöster", farbe: "#8a6d1f", datei: "orte" },
  staat: { name: "Staat und Rathäuser", farbe: "#7a2e4a", datei: "orte" },
  erlebnis: { name: "Erlebnisse", farbe: "#b01e6b", datei: "orte" },
  natur: { name: "Seen und Wasserfälle", farbe: "#147a3d", datei: "orte" },
  ski: { name: "Skigebiete", farbe: "#33547d", datei: "orte" },
  advent: { name: "Christkindl\u00admärkte", farbe: "#c8102e", datei: "advent" },
  wirtschaft: { name: "Wirtschaften und Cafés", farbe: "#9a5b00", datei: "wirtschaft" },
  unterkunft: { name: "Übernachten", farbe: "#4b4fa8", datei: "unterkunft" },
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
  zugang?: "öffentlich" | "nur von aussen" | "mit Bewilligung" | "unbekannt";
  offen?: string;
  hoehe?: number;
  jahr?: string;
  /** Wann ein Christkindlmarkt offen ist, wie «2026-11-13/2026-12-23» */
  dauer?: string;
  /** Angaben der Stadt Wien stecken mit drin. */
  quelle?: "wien";
};

export type Daten = { stand: string; orte: Ort[] };

/** Sucht den Namen rund um die Stelle, dann zeigt Google auch Fotos und Bewertungen. Ohne Namen gilt die Stelle. */
export const googleMaps = ({ name, lon, lat }: Pick<Ort, "name" | "lon" | "lat">) =>
  name
    ? `https://www.google.com/maps/search/${encodeURIComponent(name)}/@${lat},${lon},17z`
    : `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

export const hatText = (o: Ort) => Boolean(o.wiki || o.text || o.pdf || (o.info && o.info.length > 80));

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

/** Weisses Symbol auf farbigem Kreis, für die Karte und die Liste. */
export const SYMBOL = Object.fromEntries(
  // Gemerkte Märkte brauchen ihr Zeichen das ganze Jahr.
  (Object.keys(ARTEN) as Art[]).map((art) => {
    const inhalt = svg[`./symbole/${art}.svg`].replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    const bild =
      `<svg xmlns="http://www.w3.org/2000/svg" width="78" height="78" viewBox="0 0 26 26">` +
      `<circle cx="13" cy="13" r="12" fill="${ARTEN[art].farbe}" stroke="#fff" stroke-width="1.8"/>` +
      `<g fill="#fff" transform="translate(5.5 5.5)">${inhalt}</g></svg>`;
    return [art, `data:image/svg+xml,${encodeURIComponent(bild)}`];
  }),
) as Record<Art, string>;
