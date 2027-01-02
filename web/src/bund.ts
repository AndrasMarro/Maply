import { official_path, to_lv95 } from "./core/core";
import { ALLE } from "./kantone";
import type { Punkt } from "./laden";

/** Auskünfte vom Geoportal des Bundes zu einer Strecke, alle ohne Schlüssel */
const DIENST = "https://api3.geo.admin.ch/rest/services/api/MapServer/identify";

/** Was auf einer Kartenebene an der Linie liegt. Ein einzelner Punkt geht auch. */
async function an<T>(ebene: string, linie: Punkt[], signal: AbortSignal, angaben = {}): Promise<T[]> {
  // Eine Adresse darf nicht beliebig lang sein. 120 Punkte genügen, um jede Fläche zu treffen.
  const schritt = Math.ceil(linie.length / 120);
  const pfad = linie
    .filter((_, i) => i % schritt === 0 || i === linie.length - 1)
    .map(([lon, lat]) => [Number(lon.toFixed(5)), Number(lat.toFixed(5))]);
  const [lon, lat] = [pfad.map((p) => p[0]), pfad.map((p) => p[1])];
  const RAND = 0.01;
  const frage = new URLSearchParams({
    geometryType: pfad.length > 1 ? "esriGeometryPolyline" : "esriGeometryPoint",
    geometry: pfad.length > 1 ? JSON.stringify({ paths: [pfad] }) : pfad[0].join(),
    sr: "4326",
    imageDisplay: "1000,1000,96",
    mapExtent: [
      Math.min(...lon) - RAND,
      Math.min(...lat) - RAND,
      Math.max(...lon) + RAND,
      Math.max(...lat) + RAND,
    ].join(),
    tolerance: "0",
    layers: `all:${ebene}`,
    returnGeometry: "false",
    lang: "de",
    ...angaben,
  });
  const antwort = await fetch(`${DIENST}?${frage}`, { signal });
  if (!antwort.ok) throw new Error(`${ebene}: HTTP ${antwort.status}`);
  const { results } = (await antwort.json()) as { results: { id: number | string; attributes: T }[] };
  return [...new Map(results.map((r) => [r.id, r.attributes])).values()];
}

export type Sperrung = { titel: string; dauer: string; text: string };

/** Gemeldete Sperrungen und Umleitungen */
export async function sperrungenAn(linie: Punkt[], signal: AbortSignal): Promise<Sperrung[]> {
  const treffer = await an<Record<string, string | null>>(
    "ch.astra.wanderland-sperrungen_umleitungen",
    linie,
    signal,
    { tolerance: "3" },
  );
  return treffer.map((a) => ({
    titel: [a.sperrungen_type_de, a.title_de].filter(Boolean).join(": "),
    dauer: a.duration_de ?? "",
    text: a.abstract_de ?? a.reason_de ?? "",
  }));
}

export type Schiessplatz = {
  name: string;
  telefon?: string;
  web?: string;
  /** Gemeldete Tage, etwa zehn im Voraus. `tag` ist JJJJ-MM-TT, `zeit` zum Beispiel «07:30 bis 20:00». */
  termine: { tag: string; schiesst: boolean; zeit: string }[];
};

/** «0730» heisst 07:30 */
const alsUhrzeit = (z?: string | null) => z?.replace(/^(\d\d):?(\d\d)$/, "$1:$2");

/** Schiessplätze der Armee, durch deren Gefahrenzone die Strecke führt */
export async function schiessplaetzeAn(linie: Punkt[], signal: AbortSignal): Promise<Schiessplatz[]> {
  type Liste<T> = (T | null)[] | null;
  const treffer = await an<{
    bezeichnung: string | null;
    belegungsdatum: Liste<string>;
    zeit_von: Liste<string>;
    zeit_bis: Liste<string>;
    kein_schiessen: Liste<boolean>;
    infotelefonnr: string | null;
    url_de: string | null;
  }>("ch.vbs.schiessanzeigen", linie, signal);
  // Ein Platz hat oft mehrere Zonen, jede mit eigenen Terminen.
  const plaetze = new Map<string, Schiessplatz>();
  for (const a of treffer) {
    const name = a.bezeichnung ?? "Schiessplatz";
    const platz = plaetze.get(name) ?? {
      name,
      telefon: a.infotelefonnr ?? undefined,
      web: a.url_de?.startsWith("https://") ? a.url_de : undefined,
      termine: [],
    };
    plaetze.set(name, platz);
    a.belegungsdatum?.forEach((datum, i) => {
      if (!datum) return;
      const tag = datum.split(".").reverse().join("-");
      const zeit = [a.zeit_von?.[i], a.zeit_bis?.[i]].map(alsUhrzeit).filter(Boolean).join(" bis ");
      const schiesst = !a.kein_schiessen?.[i];
      if (!platz.termine.some((t) => t.tag === tag && t.zeit === zeit && t.schiesst === schiesst))
        platz.termine.push({ tag, schiesst, zeit });
    });
  }
  return [...plaetze.values()];
}

/** Östlich davon liegt nichts mehr von der Schweiz. */
export const OSTGRENZE = 10.5;

/** Die Gemeinde an einer Stelle in der Schweiz, in Liechtenstein oder in Österreich, anderswo nichts */
export async function gemeindeBei(punkt: Punkt, signal: AbortSignal) {
  return (punkt[0] < OSTGRENZE && (await schweizerGemeinde(punkt, signal))) || oesterreicherGemeinde(punkt, signal);
}

async function oesterreicherGemeinde([lon, lat]: Punkt, signal: AbortSignal) {
  const antwort = await fetch(`https://photon.komoot.io/reverse?${new URLSearchParams({ lon: String(lon), lat: String(lat), lang: "de" })}`, { signal });
  if (!antwort.ok) throw new Error(`Gemeinde: HTTP ${antwort.status}`);
  const { features } = (await antwort.json()) as { features: { properties: Record<string, string | undefined> }[] };
  const p = features[0]?.properties;
  const kanton = Object.keys(ALLE.at).find((k) => ALLE.at[k] === p?.state);
  const name = p?.city ?? p?.locality ?? p?.name ?? p?.county;
  if (p?.countrycode === "AT" && kanton && name) return { name, kanton };
}

async function schweizerGemeinde(punkt: Punkt, signal: AbortSignal) {
  // Anfang Jahr fehlt der neue Stand noch, dann gilt der alte.
  const jahr = new Date().getFullYear();
  for (const timeInstant of [jahr, jahr - 1]) {
    const [g] = await an<{ gemname: string; gde_nr: number; kanton: string }>(
      "ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill",
      [punkt],
      signal,
      { timeInstant },
    );
    // Die elf Gemeinden von Liechtenstein haben hier keinen Kanton, aber eigene Nummern.
    if (g) return { name: g.gemname, kanton: g.gde_nr > 7000 && g.gde_nr < 7012 ? "FL" : g.kanton };
  }
}

export const kantoneAn = (linie: Punkt[], signal: AbortSignal) =>
  an<{ ak: string }>("ch.swisstopo.swissboundaries3d-kanton-flaeche.fill", linie, signal).then((k) => k.map((a) => a.ak));

export type Wegkarte = { rgba: Uint8Array; breite: number; /** West, Süd, Ost und Nord in LV95 */ rahmen: Float64Array };

/** Die amtliche Wanderwegkarte rund um eine Linie. Fehlt, wenn die Gegend zu gross für ein genaues Bild ist. */
export async function wegkarte(linie: Punkt[], signal: AbortSignal, abstand = 100): Promise<Wegkarte | undefined> {
  const lv95 = to_lv95(Float64Array.from(linie.flat()));
  const [ost, nord] = [lv95.filter((_, i) => i % 2 === 0), lv95.filter((_, i) => i % 2 === 1)];
  const rand = (werte: Float64Array) => [
    Math.floor(werte.reduce((a, b) => Math.min(a, b)) - abstand),
    Math.ceil(werte.reduce((a, b) => Math.max(a, b)) + abstand),
  ];
  const [[x0, x1], [y0, y1]] = [rand(ost), rand(nord)];
  const meter = Math.max(4, Math.max(x1 - x0, y1 - y0) / 1600);
  // Gröber verschmelzen benachbarte Wege im Bild.
  if (meter > 20) return;
  const [breite, hoehe] = [Math.ceil((x1 - x0) / meter), Math.ceil((y1 - y0) / meter)];
  const rahmen = [x0, y1 - hoehe * meter, x0 + breite * meter, y1];
  const frage = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.3.0",
    REQUEST: "GetMap",
    LAYERS: "ch.swisstopo.swisstlm3d-wanderwege",
    STYLES: "",
    CRS: "EPSG:2056",
    FORMAT: "image/png",
    TRANSPARENT: "true",
    BBOX: rahmen.join(),
    WIDTH: String(breite),
    HEIGHT: String(hoehe),
  });
  const antwort = await fetch(`https://wms.geo.admin.ch/?${frage}`, { signal });
  if (!antwort.ok) throw new Error(`Wegkarte: HTTP ${antwort.status}`);
  const bild = await createImageBitmap(await antwort.blob());
  const flaeche = Object.assign(document.createElement("canvas"), { width: breite, height: hoehe }).getContext("2d")!;
  flaeche.drawImage(bild, 0, 0);
  const { data } = flaeche.getImageData(0, 0, breite, hoehe);
  return { rgba: new Uint8Array(data.buffer), breite, rahmen: Float64Array.from(rahmen) };
}

/**
 * Wegkategorie aus den Farben der amtlichen Wanderwegkarte. `stufe` ist die tiefste passende der SAC-Skala
 * (1, 2 oder 4) und fehlt, wenn weniger als die Hälfte der Strecke auf Wanderwegen liegt.
 */
export async function wegkategorie(linie: Punkt[], signal: AbortSignal) {
  const karte = await wegkarte(linie, signal);
  if (!karte) return;
  const weg = official_path(karte.rgba, karte.breite, karte.rahmen, Float64Array.from(linie.flat()));
  const kategorie = { stufe: weg.level || undefined, anteil: weg.share };
  weg.free();
  return kategorie;
}
