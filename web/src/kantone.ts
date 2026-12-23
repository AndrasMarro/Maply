import type { Feature, MultiPolygon } from "geojson";
import { dekodiere, ladeDatei } from "./laden";
import { LAENDER, LAND, type Land } from "./land";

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

export const ALLE: Record<Land, Regionen> = { ch: SCHWEIZ, at: OESTERREICH };

/** Kantone oder Bundesländer des Landes, das man gerade anschaut */
export const KANTONE = ALLE[LAND];

export const landVon = (kurz?: string) =>
  kurz === undefined ? undefined : (Object.keys(ALLE) as Land[]).find((l) => Object.hasOwn(ALLE[l], kurz));

/** Ohne den Namen in Klammern, für Sätze */
export const kantonName = (kurz: string) => ({ ...SCHWEIZ, ...OESTERREICH })[kurz]?.replace(/ \(.*/, "") ?? kurz;

/** «Kantone Uri, Bern» oder «Bundesland Tirol», bei Touren über die Grenze beides */
export const gebiete = (kurze: string[]) =>
  (Object.keys(ALLE) as Land[])
    .flatMap((l) => {
      const namen = kurze.filter((k) => landVon(k) === l).map(kantonName);
      return namen.length ? `${namen.length === 1 ? LAENDER[l].region : LAENDER[l].regionen} ${namen.join(", ")}` : [];
    })
    .join(" und ");

export type KantonFlaeche = Feature<MultiPolygon, { kurz: string }>;

export const ladeKantone = () =>
  ladeDatei<{ kurz: string; teile: string[][] }[]>("kantone").then((kantone) =>
    kantone.map(
      ({ kurz, teile }, id): KantonFlaeche => ({
        type: "Feature",
        id,
        properties: { kurz },
        geometry: { type: "MultiPolygon", coordinates: teile.map((ringe) => ringe.map((r) => dekodiere(r))) },
      }),
    ),
  );
