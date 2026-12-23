import { type GeoJSONSource, type LayerSpecification, type Map as MapLibre, Marker } from "maplibre-gl";
import { rahmenLinie, zeigeRahmen } from "./Karte";
import type { Punkt } from "./laden";
import { LAND } from "./land";
import { abschnitt, stelleAuf, wegBis } from "./linie";
import { SYMBOL } from "./orte";
import { linieVon, type Wanderung } from "./wanderungen";
import verzeichnis from "./verlaeufe.json";

/** Ein von Hand gesetzter Punkt oder ein Teil einer Wanderung, rückwärts mit `[1, 0]` */
type Stueck = Punkt | { wanderung: string; teil?: [von: number, bis: number] };

export type Schritt = {
  zeit: string;
  titel: string;
  text: string;
  /** Was an diesem Schritt nicht gesichert ist */
  ungefaehr?: string;
  quellen: string[];
  wanderung?: string;
  wege: Record<string, Stueck[]>;
  kaempfe?: { name: string; punkt: Punkt }[];
};

/** Eine Datei aus `verlaeufe/`. Der Test in `crates/data/src/verlaeufe.rs` prüft sie. */
export type Verlauf = {
  einleitung: string;
  ausgang: string;
  seiten: [string, string];
  quellen: Record<string, { name: string; url: string }>;
  einheiten: Record<string, { name: string; seite: number; staerke?: string }>;
  schritte: Schritt[];
};

export type Eintrag = (typeof verzeichnis)[number];
export const VERLAEUFE: Eintrag[] = verzeichnis.filter((v) => v.land === LAND);

const dateien = import.meta.glob<Verlauf>("./verlaeufe/*.json", { import: "default" });
export const ladeVerlauf = (id: string) => dateien[`./verlaeufe/${id}.json`]();

/** Rot und Blau bleiben auch bei Farbenblindheit unterscheidbar. */
export const SEITENFARBEN = ["#c2261a", "#1d4ed8"];

const FARBE = ["get", "farbe"] as never;
const RUND = { "line-cap": "round" as const, "line-join": "round" as const };
const ebenen = (source: string, deckkraft: number, dick: number): LayerSpecification[] => [
  {
    id: `${source}-rand`,
    type: "line",
    source,
    layout: RUND,
    paint: { "line-color": "#fff", "line-width": dick + 3, "line-opacity": deckkraft },
  },
  {
    id: `${source}-fest`,
    type: "line",
    source,
    filter: ["get", "fest"],
    layout: RUND,
    paint: { "line-color": FARBE, "line-width": dick, "line-opacity": deckkraft },
  },
  {
    id: `${source}-ungefaehr`,
    type: "line",
    source,
    filter: ["!", ["get", "fest"]],
    paint: { "line-color": FARBE, "line-width": dick, "line-opacity": deckkraft, "line-dasharray": [1.6, 1] },
  },
];
const EBENEN = [...ebenen("verlauf-weg", 0.4, 3), ...ebenen("verlauf-jetzt", 1, 4.5)];

type Zug = { id: string; farbe: string; linie: Punkt[]; fest: boolean[] };

/** Zerlegt den Weg in Stücke auf Wanderungen und geschätzte Stücke. */
function striche({ farbe, fest }: Zug, punkte: Punkt[]) {
  const stuecke: { fest: boolean; punkte: Punkt[] }[] = [];
  for (let i = 1; i < punkte.length; i++) {
    if (stuecke.at(-1)?.fest !== fest[i]) stuecke.push({ fest: fest[i], punkte: [punkte[i - 1]] });
    stuecke.at(-1)!.punkte.push(punkte[i]);
  }
  return stuecke.map(({ fest, punkte }) => ({
    type: "Feature" as const,
    properties: { farbe, fest },
    geometry: { type: "LineString" as const, coordinates: punkte },
  }));
}

/** Zeichnet einen Verlauf über die Karte. `beende` räumt alles wieder weg. */
export function starteVerlauf(karte: MapLibre, v: Verlauf, routen: Wanderung[]) {
  const wanderlinie = (id: string) => linieVon(routen.find((w) => w.id === id)!);
  const zuege = v.schritte.map((s) =>
    Object.entries(s.wege).map(([id, weg]): Zug => {
      const zug: Zug = { id, farbe: SEITENFARBEN[v.einheiten[id].seite], linie: [], fest: [] };
      for (const stueck of weg) {
        const punkte = Array.isArray(stueck)
          ? [stueck]
          : abschnitt(wanderlinie(stueck.wanderung), ...(stueck.teil ?? [0, 1]));
        punkte.forEach((p, i) => {
          zug.linie.push(p);
          zug.fest.push(i > 0);
        });
      }
      return zug;
    }),
  );
  for (const id of ["verlauf-weg", "verlauf-jetzt"]) {
    karte.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  }
  for (const e of EBENEN) karte.addLayer(e, "buendel");
  const setze = (id: string, features: ReturnType<typeof striche>) =>
    karte.getSource<GeoJSONSource>(id)?.setData({ type: "FeatureCollection", features });

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
  let schritt = -1;
  let marken: { zug: Zug; marke: Marker; unten: boolean; breite: number }[] = [];
  let kaempfe: Marker[] = [];

  /** Schilder weichen einander und den Punkten aus: Die eine Seite stapelt nach oben, die andere nach unten. */
  const ordne = () => {
    const punkte = marken.map((m) => karte.project(m.marke.getLngLat()));
    const schilder: { x: number; y: number; breite: number }[] = [];
    for (const [i, { marke, unten, breite }] of marken.entries()) {
      const { x, y } = punkte[i];
      const hoehe = (stufe: number) => y + (unten ? 1 : -1) * (20 + stufe * 24);
      const besetzt = (h: number) =>
        schilder.some((s) => Math.abs(s.x - x) < (s.breite + breite) / 2 + 4 && Math.abs(s.y - h) < 23) ||
        punkte.some((p) => Math.abs(p.x - x) < breite / 2 + 8 && Math.abs(p.y - h) < 19);
      let stufe = 0;
      while (besetzt(hoehe(stufe))) stufe++;
      schilder.push({ x, y: hoehe(stufe), breite });
      marke.getElement().style.setProperty("--abstand", `${20 + stufe * 24}px`);
    }
  };
  const marke = (element: HTMLElement, punkt: Punkt) => {
    element.setAttribute("aria-hidden", "true");
    return new Marker({ element }).setLngLat(punkt).addTo(karte);
  };
  const raeume = () => {
    for (const m of [...marken.map((m) => m.marke), ...kaempfe]) m.remove();
  };
  const beginne = (nummer: number) => {
    schritt = nummer;
    raeume();
    kaempfe = (v.schritte[nummer].kaempfe ?? []).map(({ name, punkt }) => {
      const bild = new Image(30, 30);
      bild.src = SYMBOL.schlacht;
      bild.alt = name;
      bild.className = "kampf";
      return marke(bild, punkt);
    });
    marken = zuege[nummer].map((zug, i) => {
      const { name, seite } = v.einheiten[zug.id];
      const element = document.createElement("div");
      const unten = seite === 1;
      element.className = unten ? "einheit unten" : "einheit";
      element.style.setProperty("--seite", zug.farbe);
      // Die Striche weiter entfernter Schilder laufen hinter den näheren durch.
      element.style.zIndex = String(zuege[nummer].length - i);
      const schild = document.createElement("span");
      schild.textContent = name;
      element.append(schild);
      return { zug, unten, marke: marke(element, zug.linie[0]), breite: schild.offsetWidth };
    });
    setze("verlauf-weg", zuege.slice(0, nummer + 1).flatMap((zs) => zs.flatMap((z) => striche(z, z.linie))));
    zeigeRahmen(karte, rahmenLinie(zuege[nummer].flatMap((z) => z.linie)), 14, 80);
  };
  karte.on("move", ordne);

  return {
    /** `stand` zählt die Schritte, 2,5 ist die Mitte des dritten. */
    zeige(stand: number) {
      const nummer = Math.min(Math.floor(stand), v.schritte.length - 1);
      if (nummer !== schritt) beginne(nummer);
      // Im letzten Viertel steht alles still, damit man das Ergebnis ansehen kann.
      const anteil = ruhig.matches ? 1 : Math.min(1, (stand - nummer) / 0.75);
      for (const { zug, marke } of marken) marke.setLngLat(stelleAuf(zug.linie, anteil));
      setze("verlauf-jetzt", marken.flatMap(({ zug }) => striche(zug, wegBis(zug.linie, anteil))));
      ordne();
    },
    beende() {
      karte.off("move", ordne);
      raeume();
      for (const { id } of EBENEN) karte.removeLayer(id);
      for (const id of ["verlauf-weg", "verlauf-jetzt"]) karte.removeSource(id);
    },
  };
}
