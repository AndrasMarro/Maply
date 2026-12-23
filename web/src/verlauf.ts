import { type GeoJSONSource, type LayerSpecification, type Map as MapLibre, Marker } from "maplibre-gl";
import { rahmenLinie, rand } from "./Karte";
import type { Punkt } from "./laden";
import { LAND } from "./land";
import { abschnitt, glaette, stelleAuf, wegBis } from "./linie";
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
  /** Von wann bis wann eine Einheit unterwegs ist, als Anteil der Bewegung. Sonst die ganze Zeit. */
  takt?: Record<string, [von: number, bis: number]>;
  geschlagen?: string[];
};

export type Einheit = { name: string; seite: number; staerke?: string; reiter?: boolean; zeichen?: string };

/** Eine Datei aus `verlaeufe/`. Der Test in `crates/data/src/verlaeufe.rs` prüft sie. */
export type Verlauf = {
  spruch: string;
  einleitung: string;
  ausgang: string;
  ergebnis: { text: string; seite?: number };
  seiten: [string, string];
  quellen: Record<string, { name: string; url: string }>;
  einheiten: Record<string, Einheit>;
  schritte: Schritt[];
};

export type Eintrag = (typeof verzeichnis)[number];
export const VERLAEUFE: Eintrag[] = verzeichnis.filter((v) => v.land === LAND);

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
  schiff: "M2.5 15.5h19L18.8 21H5.2ZM11 2.5V14H4.5C6.5 11 9 7 11 2.5ZM12.8 5c2.7 2.2 4.7 5.2 5.7 9h-5.7Z",
};
const SCHWERTER = '<svg viewBox="0 0 24 24"><path d="M5 4 17 16M19 4 7 16M4.5 13.5 10 19M19.5 13.5 14 19M7 16l-3 3.5M17 16l3 3.5"/></svg>';
export const truppenPfad = (e: Einheit) => TRUPPEN[e.zeichen ?? (e.reiter ? "reiter" : "fahne")];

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
const EBENEN: LayerSpecification[] = [
  ...ebenen("verlauf-weg", 0.4, 3.5),
  {
    id: "verlauf-pfeil",
    type: "symbol",
    source: "verlauf-pfeil",
    layout: {
      "icon-image": ["concat", "verlauf-pfeil-", ["get", "seite"]],
      "icon-rotate": ["get", "winkel"],
      "icon-rotation-alignment": "map",
      "icon-anchor": "top",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  },
  ...ebenen("verlauf-jetzt", 1, 5.5),
];
const QUELLEN = ["verlauf-weg", "verlauf-pfeil", "verlauf-jetzt"];
/** Die Maske um das Land würde Wege im Ausland verdecken. */
const MASKE = ["ausland", "grenze"];

/** Eine Pfeilspitze nach Norden in der Farbe der Seite */
function pfeilspitze(farbe: string) {
  const flaeche = document.createElement("canvas");
  flaeche.width = flaeche.height = 60;
  const stift = flaeche.getContext("2d")!;
  const spitze = new Path2D("M30 5 55 52 30 41 5 52Z");
  stift.lineJoin = "round";
  stift.strokeStyle = "#fff";
  stift.lineWidth = 8;
  stift.stroke(spitze);
  stift.fillStyle = farbe;
  stift.fill(spitze);
  return stift.getImageData(0, 0, 60, 60);
}

type Zug = { id: string; farbe: string; linie: Punkt[]; fest: boolean[]; takt: [von: number, bis: number] };

/** Wie weit ein Zug zur Zeit `t` ist: Er fährt an, zieht und bremst. */
const fortschritt = ({ takt: [von, bis] }: Zug, t: number) => {
  const x = Math.min(1, Math.max(0, (t - von) / (bis - von)));
  return x * x * (3 - 2 * x);
};

const abstand = ([a, b]: Punkt, [c, d]: Punkt) => Math.hypot((a - c) * Math.cos((b * Math.PI) / 180), b - d);

/** Wann das Gefecht losgeht: sobald beide Seiten so nahe dran sind wie sonst nie in diesem Schritt */
function zeitpunkt(ort: Punkt, seiten: Zug[][]) {
  let [bester, wann] = [Infinity, 0];
  for (let t = 0; t <= 1.001; t += 0.04) {
    const weite = Math.max(
      ...seiten.filter((s) => s.length).map((s) => Math.min(...s.map((z) => abstand(stelleAuf(z.linie, fortschritt(z, t)), ort)))),
    );
    if (weite < bester * 0.98) [bester, wann] = [weite, t];
  }
  return wann;
}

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
  SEITENFARBEN.forEach((farbe, i) => {
    if (!karte.hasImage(`verlauf-pfeil-${i}`)) karte.addImage(`verlauf-pfeil-${i}`, pfeilspitze(farbe), { pixelRatio: 3 });
  });
  for (const id of QUELLEN) {
    karte.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  }
  for (const e of EBENEN) karte.addLayer(e, "buendel");
  for (const id of MASKE) karte.setLayoutProperty(id, "visibility", "none");
  const setze = (id: string, features: GeoJSON.Feature[]) =>
    karte.getSource<GeoJSONSource>(id)?.setData({ type: "FeatureCollection", features });
  const tafel = document.createElement("div");
  tafel.className = "tafel";
  tafel.setAttribute("aria-hidden", "true");
  karte.getContainer().append(tafel);

  const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
  let schritt = -1;
  let amEnde: boolean | undefined;
  let marken: { zug: Zug; marke: Marker; unten: boolean; breite: number; weicht: number }[] = [];
  let kaempfe: { marke: Marker; wann: number }[] = [];

  /** Schilder weichen einander und den Zeichen aus: Die eine Seite stapelt nach oben, die andere nach unten. */
  const ordne = () => {
    const punkte = marken.map((m) => karte.project(m.marke.getLngLat()));
    const schilder: { x: number; y: number; breite: number }[] = [];
    for (const [i, { marke, unten, breite }] of marken.entries()) {
      const { x, y } = punkte[i];
      const hoehe = (stufe: number) => y + (unten ? 1 : -1) * (27 + stufe * 24);
      const besetzt = (h: number) =>
        schilder.some((s) => Math.abs(s.x - x) < (s.breite + breite) / 2 + 4 && Math.abs(s.y - h) < 23) ||
        punkte.some((p) => Math.abs(p.x - x) < breite / 2 + 14 && Math.abs(p.y - h) < 25);
      let stufe = 0;
      while (besetzt(hoehe(stufe))) stufe++;
      schilder.push({ x, y: hoehe(stufe), breite });
      marke.getElement().style.setProperty("--abstand", `${27 + stufe * 24}px`);
    }
  };
  const marke = (klasse: string, inhalt: string, punkt: Punkt) => {
    const element = document.createElement("div");
    element.className = klasse;
    element.innerHTML = inhalt;
    element.setAttribute("aria-hidden", "true");
    return new Marker({ element }).setLngLat(punkt).addTo(karte);
  };
  const raeume = () => {
    for (const { marke } of [...marken, ...kaempfe]) marke.remove();
  };
  const beginne = (nummer: number) => {
    schritt = nummer;
    raeume();
    const { kaempfe: orte = [], geschlagen = [] } = v.schritte[nummer];
    const hier = zuege[nummer];
    const seiten = [0, 1].map((s) => hier.filter((z) => v.einheiten[z.id].seite === s));
    const gefechte = orte.map(({ punkt }) => ({ punkt, wann: zeitpunkt(punkt, seiten) }));
    kaempfe = gefechte.map(({ punkt, wann }) => ({
      wann,
      marke: marke("kampf", `<i></i>${SCHWERTER}`, punkt),
    }));
    marken = hier.map((zug, i) => {
      const einheit = v.einheiten[zug.id];
      const unten = einheit.seite === 1;
      const zeichen = `<i><svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${truppenPfad(einheit)}"/></svg></i>`;
      const neu = marke(unten ? "einheit unten" : "einheit", zeichen, zug.linie[0]);
      const element = neu.getElement();
      element.style.setProperty("--seite", zug.farbe);
      // Die Striche weiter entfernter Schilder laufen hinter den näheren durch.
      element.style.zIndex = String(hier.length - i);
      const schild = document.createElement("span");
      schild.textContent = einheit.name;
      element.append(schild);
      // Wer unterliegt, weicht ab dem Gefecht, dem er am nächsten kommt.
      const naehe = (g: { punkt: Punkt }) => Math.min(...zug.linie.map((p) => abstand(p, g.punkt)));
      const [gefecht] = [...gefechte].sort((a, b) => naehe(a) - naehe(b));
      const weicht = geschlagen.includes(zug.id) ? (gefecht?.wann ?? 0.4) + 0.15 : Infinity;
      return { zug, unten, marke: neu, breite: schild.offsetWidth, weicht };
    });
    setze("verlauf-weg", zuege.slice(0, nummer + 1).flatMap((zs) => zs.flatMap((z) => striche(z, z.linie))));
    setze(
      "verlauf-pfeil",
      hier.filter((z) => z.linie.length > 1).map((z) => {
        const [ziel, davor] = [z.linie.at(-1)!, stelleAuf(z.linie, 0.97)];
        const winkel = Math.atan2((ziel[0] - davor[0]) * Math.cos((ziel[1] * Math.PI) / 180), ziel[1] - davor[1]);
        return {
          type: "Feature",
          properties: { seite: v.einheiten[z.id].seite, winkel: (winkel * 180) / Math.PI },
          geometry: { type: "Point", coordinates: ziel },
        };
      }),
    );
    // Oben braucht es mehr Platz: Dort liegen Knöpfe, und die Schilder der einen Seite stapeln sich nach oben.
    karte.fitBounds(rahmenLinie(hier.flatMap((z) => z.linie)), { padding: { ...rand(70), top: 120 }, maxZoom: 14 });
  };
  /** Oben auf der Karte steht, welcher Tag ist, und am Schluss das Ergebnis. */
  const beschrifte = (ende: boolean) => {
    amEnde = ende;
    const { text, seite } = v.ergebnis;
    tafel.textContent = ende ? text : v.schritte[schritt].zeit;
    tafel.classList.toggle("ergebnis", ende);
    tafel.style.setProperty("--seite", seite === undefined ? "#3f3f46" : SEITENFARBEN[seite]);
  };
  karte.on("move", ordne);

  return {
    /** `stand` zählt die Schritte, 2,5 ist die Mitte des dritten. */
    zeige(stand: number, laeuft: boolean) {
      const nummer = Math.min(Math.floor(stand), v.schritte.length - 1);
      const ende = stand >= v.schritte.length;
      const neu = nummer !== schritt;
      if (neu) beginne(nummer);
      if (neu || ende !== amEnde) beschrifte(ende);
      // Im letzten Viertel (t über 1) steht alles still, damit man das Ergebnis ansehen kann.
      const t = ruhig.matches ? 1.33 : (stand - nummer) / 0.75;
      karte.getCanvasContainer().classList.toggle("spielt", laeuft);
      for (const { zug, marke, weicht } of marken) {
        marke.setLngLat(stelleAuf(zug.linie, fortschritt(zug, t)));
        const { classList } = marke.getElement();
        classList.toggle("zieht", zug.linie.length > 1 && t > zug.takt[0] && t < zug.takt[1]);
        classList.toggle("geschlagen", t >= weicht);
      }
      for (const { marke, wann } of kaempfe) {
        const { classList } = marke.getElement();
        classList.toggle("vorher", t < wann - 0.08);
        classList.toggle("tobt", t >= wann - 0.08 && t < wann + 0.35 && !ende);
      }
      setze("verlauf-jetzt", marken.flatMap(({ zug }) => striche(zug, wegBis(zug.linie, fortschritt(zug, t)))));
      ordne();
    },
    beende() {
      karte.off("move", ordne);
      raeume();
      tafel.remove();
      karte.getCanvasContainer().classList.remove("spielt");
      for (const { id } of EBENEN) karte.removeLayer(id);
      for (const id of QUELLEN) karte.removeSource(id);
      for (const id of MASKE) karte.setLayoutProperty(id, "visibility", "visible");
    },
  };
}
