import type { Feature, MultiPolygon } from "geojson";
import { dekodiere, ladeDatei } from "./laden";

/** Deutscher Name und, wo er abweicht, der eigene */
export const KANTONE: Record<string, string> = {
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

/** Ohne den Namen in Klammern, für Sätze */
export const kantonName = (kurz: string) => KANTONE[kurz]?.replace(/ \(.*/, "") ?? kurz;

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
