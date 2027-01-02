import type { GeoJSONSource, LayerSpecification, Map as MapLibre, MapLibreEvent } from "maplibre-gl";
import { GELAENDE } from "./gelaende";
import { rahmenLinie, rand } from "./Karte";
import type { Punkt } from "./laden";
import { abschnitt, glaette, meter, stelleAuf } from "./linie";
import type { Fahne } from "./banner";
import { figurVon, ladeFiguren } from "./figuren";
import { BLANK, legeFeld } from "./schlachtfeld";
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
  /** Stärken, die nur in diesem Schritt gelten */
  mann?: Record<string, number>;
  wege: Record<string, Stueck[]>;
  kaempfe?: { name: string; punkt: Punkt }[];
  /** Von wann bis wann eine Einheit unterwegs ist, als Anteil der Bewegung. Sonst die ganze Zeit. */
  takt?: Record<string, [von: number, bis: number]>;
  geschlagen?: string[];
};

export type Einheit = {
  name: string;
  seite: number;
  mann?: number;
  /** Statt der Mannschaft, etwa «112 Geschütze», gezeichnet mit so vielen `bloecke` */
  zahl?: string;
  bloecke?: number;
  staerke?: string;
  reiter?: boolean;
  zeichen?: string;
  /** Ein Modell aus `models/`, wenn die Einheit anders aussieht als das übrige Fussvolk ihrer Seite */
  figur?: string;
  fahne?: Fahne;
};

/** Stadtmauer, Laufgraben, Palisade, Brücke oder nur der Name eines Orts, sichtbar ab dem Schritt `ab` */
export type Anlage = { art: string; name?: string; punkte: Punkt[]; ab?: number };

/** Eine Datei aus `verlaeufe/`. Der Test in `crates/data/src/verlaeufe.rs` prüft sie. */
export type Verlauf = {
  spruch: string;
  einleitung: string;
  ausgang: string;
  ergebnis: { text: string; seite?: number };
  seiten: [string, string];
  quellen: Record<string, { name: string; url: string }>;
  /** So viele standen auf beiden Seiten, `block` legt den Massstab der Zeichnung fest */
  heere: { mann: number[]; text: string; quellen: string[]; block?: number };
  anlagen?: Anlage[];
  /** Welche Figur das Fussvolk jeder Seite zeigt, ein Modell aus `models/` */
  fussvolk: [string, string];
  einheiten: Record<string, Einheit>;
  schritte: Schritt[];
};

export type Eintrag = (typeof verzeichnis)[number];
export const VERLAEUFE: Eintrag[] = verzeichnis;

const dateien = import.meta.glob<Verlauf>("./verlaeufe/*.json", { import: "default" });
export const ladeVerlauf = (id: string) => dateien[`./verlaeufe/${id}.json`]();

/** Rot und Blau bleiben auch bei Farbenblindheit unterscheidbar. */
export const SEITENFARBEN = ["#c2261a", "#1d4ed8"];

/** Zeichen der Truppen, 24 auf 24 */
const TRUPPEN: Record<string, string> = {
  fahne: "M5.5 3h2v18.5h-2ZM8.5 4c3.4-1.7 5.6 1.5 11 0l-2.2 4.4 2.2 4.4c-5.4 1.5-7.6-1.7-11 0Z",
  reiter:
    "M7.5 21.5h11v-2.2c0-1.2-.7-2-1.2-3 1.6-2.5 1.9-5.6.5-8.2-1.3-2.5-3.6-3.9-6.2-4.3L10.8 1.8 9.3 4.1C7.5 5.3 6.3 7.2 5.7 9.2L4 12.5c-.5 1 .1 2.1 1.2 2.3l1.5.2 1.4-1.4c1 .2 1.9 0 2.7-.5.1 1.6-.5 2.8-1.7 4-.9.9-1.6 1.8-1.6 3Z",
  geschuetz:
    "M2.5 8.8 18.5 4l1.4 4.6-11.6 4.2c-1.5.4-2.8 1.2-3.7 2.3ZM9 13.8a4.1 4.1 0 1 0 0 8.2 4.1 4.1 0 0 0 0-8.2Zm0 2.7a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8ZM14.2 18h7.3v2h-7.6Z",
  festung: "M5 3.5h3v2h2.5v-2h3v2H16v-2h3v6L17.5 11v10.5h-4V17a1.5 1.5 0 0 0-3 0v4.5h-4V11L5 9.5Z",
  stab: "M4 4.5h1.8V21H4ZM7 5h13l-3.6 4.2L20 13.4H7Z",
  schiff: "M2.5 15.5h19L18.8 21H5.2ZM11 2.5V14H4.5C6.5 11 9 7 11 2.5ZM12.8 5c2.7 2.2 4.7 5.2 5.7 9h-5.7Z",
};
export const truppenPfad = (e: Einheit) => TRUPPEN[e.zeichen ?? (e.reiter ? "reiter" : "fahne")];

/** Die Wege der früheren Schritte bleiben als feine Linie stehen. */
const VORHER: LayerSpecification = {
  id: "verlauf-vorher",
  type: "line",
  source: "verlauf-vorher",
  layout: { "line-cap": "round", "line-join": "round" },
  paint: { "line-color": ["get", "farbe"], "line-width": 2.5, "line-opacity": 0.35 },
};
/** Die Maske um das Land würde Wege im Ausland verdecken, und die Kantone von heute gab es noch nicht. */
const MASKE = ["ausland", "grenze", "kantone", "kantone-rand", "kantone-linie", "kanton-maske", "kanton-linie", "kantone-namen"];

/** Mit so vielen Blöcken stehen die Grössten da, alle anderen im gleichen Massstab. */
export function blockgroesse(v: Verlauf) {
  if (v.heere.block) return v.heere.block;
  const groesste = Math.max(...[...Object.values(v.einheiten).map((e) => e.mann), ...v.schritte.flatMap((s) => Object.values(s.mann ?? {}))].map((m) => m ?? 0));
  return [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].find((n) => groesste / n <= 24) ?? 10_000;
}

export type Zug = { id: string; farbe: string; linie: Punkt[]; fest: boolean[]; takt: [von: number, bis: number] };

/** Wie weit ein Zug zur Zeit `t` ist: Er fährt an, zieht und bremst. */
export const fortschritt = ({ takt: [von, bis] }: Zug, t: number) => {
  const x = Math.min(1, Math.max(0, (t - von) / (bis - von)));
  return x * x * (3 - 2 * x);
};

/** Wann das Gefecht losgeht: sobald beide Seiten so nahe dran sind wie sonst nie in diesem Schritt */
function zeitpunkt(ort: Punkt, seiten: Zug[][]) {
  let [bester, wann] = [Infinity, 0];
  for (let t = 0; t <= 1.001; t += 0.04) {
    const weite = Math.max(
      ...seiten.filter((s) => s.length).map((s) => Math.min(...s.map((z) => meter(stelleAuf(z.linie, fortschritt(z, t)), ort)))),
    );
    if (weite < bester * 0.98) [bester, wann] = [weite, t];
  }
  return wann;
}

type Abstand = Record<"top" | "bottom" | "left" | "right", number>;

/**
 * Zeichnet einen Verlauf über die Karte. Als Film ist die Karte geneigt, das Gelände plastisch, und die Kamera wandert
 * langsam mit. `beende` räumt alles wieder weg.
 */
export function starteVerlauf(karte: MapLibre, v: Verlauf, routen: Wanderung[], film?: () => Abstand) {
  const wanderlinie = (id: string) => linieVon(routen.find((w) => w.id === id)!);
  const zuege = v.schritte.map((s) =>
    Object.entries(s.wege).map(([id, weg]): Zug => {
      const zug: Zug = { id, farbe: SEITENFARBEN[v.einheiten[id].seite], linie: [], fest: [], takt: s.takt?.[id] ?? [0, 1] };
      let vonHand: Punkt[] = [];
      const lege = (punkte: Punkt[], fest: boolean) =>
        punkte.forEach((p, i) => {
          zug.linie.push(p);
          zug.fest.push(fest && i > 0);
        });
      for (const stueck of weg) {
        if (Array.isArray(stueck)) {
          vonHand.push(stueck);
          continue;
        }
        lege(glaette(vonHand), false);
        vonHand = [];
        lege(abschnitt(wanderlinie(stueck.wanderung), ...(stueck.teil ?? [0, 1])), true);
      }
      lege(glaette(vonHand), false);
      return zug;
    }),
  );
  const block = blockgroesse(v);
  const pulver = Object.values(v.einheiten).some((e) => !BLANK.includes(figurVon(e, v)));
  karte.addSource(VORHER.id, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  karte.addLayer(VORHER, "orte-punkte");
  for (const id of MASKE) karte.setLayoutProperty(id, "visibility", "none");
  if (film) {
    karte.addSource("verlauf-gelaende", GELAENDE);
    karte.setTerrain({ source: "verlauf-gelaende", exaggeration: 1.3 });
  }
  const feld = legeFeld(karte);
  ladeFiguren([...new Set(Object.values(v.einheiten).map((e) => figurVon(e, v)))])
    .catch((e) => console.error("Figuren", e))
    .then(feld.bereit);
  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
  let schritt = -1;
  let truppen: Parameters<typeof feld.zeige>[0]["truppen"] = [];
  let kaempfe: { name: string; punkt: Punkt; wann: number }[] = [];
  /** Wer die Karte selbst bewegt, behält sie bis zum nächsten Schritt. */
  let vonHand = false;
  let richtung = 0;
  let verdeckt = 0;
  /** Zum Gefecht fährt die Kamera einmal näher heran. */
  let nah = false;
  const greift = (e: MapLibreEvent) => {
    if (e.originalEvent) vonHand = true;
  };
  karte.on("movestart", greift);

  const beginne = (nummer: number) => {
    schritt = nummer;
    vonHand = false;
    nah = false;
    const { kaempfe: orte = [], geschlagen = [], mann } = v.schritte[nummer];
    const hier = zuege[nummer];
    const seiten = [0, 1].map((s) => hier.filter((z) => v.einheiten[z.id].seite === s));
    kaempfe = orte.map((k) => ({ ...k, wann: zeitpunkt(k.punkt, seiten) }));
    truppen = hier.map((zug) => {
      const einheit = v.einheiten[zug.id];
      // Wer unterliegt, weicht ab dem Gefecht, dem er am nächsten kommt.
      const naehe = (g: { punkt: Punkt }) => Math.min(...zug.linie.map((p) => meter(p, g.punkt)));
      const [gefecht] = [...kaempfe].sort((a, b) => naehe(a) - naehe(b));
      const weicht = geschlagen.includes(zug.id) ? (gefecht?.wann ?? 0.4) + 0.15 : Infinity;
      return { zug, einheit, figur: figurVon(einheit, v), mann: mann?.[zug.id] ?? einheit.mann, weicht };
    });
    karte.getSource<GeoJSONSource>(VORHER.id)?.setData({
      type: "FeatureCollection",
      features: zuege.slice(0, nummer).flatMap((zs) =>
        zs.map(({ farbe, linie }) => ({
          type: "Feature" as const,
          properties: { farbe },
          geometry: { type: "LineString" as const, coordinates: linie },
        })),
      ),
    });
    richtung = film && !ruhig.matches ? (nummer % 2 ? 7 : -7) : 0;
    const abstand = film?.() ?? { ...rand(70), top: 110, bottom: 120 };
    verdeckt = film ? abstand.bottom - 60 : 0;
    karte.fitBounds(rahmenLinie([...hier.flatMap((z) => z.linie), ...orte.map((k) => k.punkt)]), {
      // Am Rand braucht es Platz für Schilder, im Film auch für Titel und Text.
      padding: abstand,
      maxZoom: 15.2,
      pitch: film ? 42 : 0,
      bearing: richtung,
      duration: ruhig.matches ? 0 : 1600,
    });
  };

  return {
    /** `stand` zählt die Schritte, 2,5 ist die Mitte des dritten. */
    zeige(stand: number, laeuft: boolean) {
      const nummer = Math.min(Math.floor(stand), v.schritte.length - 1);
      const ende = stand >= v.schritte.length;
      if (nummer !== schritt) beginne(nummer);
      // Im letzten Viertel (t über 1) steht alles still, damit man das Ergebnis ansehen kann.
      const t = ruhig.matches ? 1.33 : (stand - nummer) / 0.75;
      const schwenk = (x: number) => richtung * (1 - 1.5 * x);
      if (laeuft && richtung && !vonHand && !karte.isMoving()) {
        const [k] = kaempfe;
        if (k && !nah && t > k.wann - 0.3 && t < k.wann) {
          nah = true;
          const mitte = karte.getCenter();
          const [lon, lat] = [mitte.lng + (k.punkt[0] - mitte.lng) * 0.25, mitte.lat + (k.punkt[1] - mitte.lat) * 0.25];
          // Während der Fahrt dreht die Karte weiter, darum zählt der Winkel am Ende.
          karte.easeTo({ center: [lon, lat], zoom: karte.getZoom() + 0.3, bearing: schwenk(stand - nummer + 0.16), duration: 2900 });
        } else karte.setBearing(schwenk(stand - nummer));
      }
      feld.zeige({
        t,
        uhr: stand * 18,
        truppen,
        kaempfe,
        block,
        pulver,
        verdeckt,
        ende,
        anlagen: (v.anlagen ?? []).filter((a) => (a.ab ?? 0) <= nummer),
      });
      return {
        zieht: truppen.some(({ zug }) => zug.linie.length > 1 && t > zug.takt[0] && t < zug.takt[1]),
        tobt: !ende && kaempfe.some((k) => t >= k.wann - 0.08 && t < k.wann + 0.35),
      };
    },
    beende() {
      karte.off("movestart", greift);
      feld.weg();
      // Ging die Grafik verloren, ist der Stil schon weg.
      if (!karte.style) return;
      karte.removeLayer(VORHER.id);
      karte.removeSource(VORHER.id);
      if (film) {
        karte.setTerrain(null);
        karte.removeSource("verlauf-gelaende");
        karte.jumpTo({ pitch: 0, bearing: 0 });
      }
      for (const id of MASKE) karte.setLayoutProperty(id, "visibility", "visible");
    },
  };
}
