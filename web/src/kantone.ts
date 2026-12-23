import type { Feature, MultiPolygon } from "geojson";
import { dekodiere, ladeDatei } from "./laden";
import { ALLE_LAENDER, LAENDER, type Land } from "./land";

type Regionen = Record<string, string>;

/** Deutscher Name und, wo er abweicht, der eigene */
const SCHWEIZ: Regionen = {
  AG: "Aargau",
  AI: "Appenzell Innerrhoden",
  AR: "Appenzell Ausserrhoden",
  BE: "Bern",
  BL: "Basel-Landschaft",
  BS: "Basel-Stadt",
  FR: "Freiburg (Fribourg)",
  GE: "Genf (Genève)",
  GL: "Glarus",
  GR: "Graubünden",
  JU: "Jura",
  LU: "Luzern",
  NE: "Neuenburg (Neuchâtel)",
  NW: "Nidwalden",
  OW: "Obwalden",
  SG: "St. Gallen",
  SH: "Schaffhausen",
  SO: "Solothurn",
  SZ: "Schwyz",
  TG: "Thurgau",
  TI: "Tessin (Ticino)",
  UR: "Uri",
  VD: "Waadt (Vaud)",
  VS: "Wallis (Valais)",
  ZG: "Zug",
  ZH: "Zürich",
};

/** Kein Kürzel darf gleich lauten wie das eines Kantons, daran erkennt Maply das Land. */
const OESTERREICH: Regionen = {
  Bgld: "Burgenland",
  Ktn: "Kärnten",
  NÖ: "Niederösterreich",
  OÖ: "Oberösterreich",
  Sbg: "Salzburg",
  Stmk: "Steiermark",
  Tir: "Tirol",
  Vbg: "Vorarlberg",
  Wien: "Wien",
};

const LIECHTENSTEIN: Regionen = { FL: "Liechtenstein" };

export const ALLE: Record<Land, Regionen> = { ch: SCHWEIZ, at: OESTERREICH, li: LIECHTENSTEIN };

export const landVon = (kurz?: string) =>
  kurz === undefined ? undefined : (Object.keys(ALLE) as Land[]).find((l) => Object.hasOwn(ALLE[l], kurz));

/** Ohne den Namen in Klammern, für Sätze */
export const kantonName = (kurz: string) => ({ ...SCHWEIZ, ...OESTERREICH, ...LIECHTENSTEIN })[kurz]?.replace(/ \(.*/, "") ?? kurz;

/** «Kantone Uri, Bern» oder «Bundesland Tirol», bei Touren über die Grenze beides */
export const gebiete = (kurze: string[]) =>
  (Object.keys(ALLE) as Land[])
    .flatMap((l) => {
      const namen = kurze.filter((k) => landVon(k) === l).map(kantonName);
      return namen.length ? `${namen.length === 1 ? LAENDER[l].region : LAENDER[l].regionen} ${namen.join(", ")}` : [];
    })
    .join(" und ");

export type KantonFlaeche = Feature<MultiPolygon, { kurz: string }>;

/** Der Umriss als Pfad für ein SVG, die längere Seite ist 100 lang. */
export function umriss({ geometry }: KantonFlaeche) {
  const ringe = geometry.coordinates.flat();
  const rand = (i: number, was: (...n: number[]) => number) => ringe.flat().reduce((m, p) => was(m, p[i]), ringe[0][0][i]);
  const [west, ost, sued, nord] = [rand(0, Math.min), rand(0, Math.max), rand(1, Math.min), rand(1, Math.max)];
  const stauchung = Math.cos((((sued + nord) / 2) * Math.PI) / 180);
  const mass = 100 / Math.max((ost - west) * stauchung, nord - sued);
  const punkt = ([x, y]: number[]) => `${((x - west) * stauchung * mass).toFixed(1)} ${((nord - y) * mass).toFixed(1)}`;
  return {
    d: ringe.map((r) => `M${r.map(punkt).join("L")}Z`).join(""),
    breite: (ost - west) * stauchung * mass,
    hoehe: (nord - sued) * mass,
  };
}

export const ladeKantone = (land: Land) =>
  ladeDatei<{ kurz: string; teile: string[][] }[]>(land, "kantone").then((kantone) =>
    kantone.map(
      ({ kurz, teile }, id): KantonFlaeche => ({
        type: "Feature",
        // Über alle Länder eindeutig
        id: 100 * ALLE_LAENDER.indexOf(land) + id,
        properties: { kurz },
        geometry: { type: "MultiPolygon", coordinates: teile.map((ringe) => ringe.map((r) => dekodiere(r))) },
      }),
    ),
  );
