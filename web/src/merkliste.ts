import type { Idee, Reise } from "./ausflug";
import { istOrt } from "./besucht";
import { besteZeit, type Saison, SAISONS, schneefrei } from "./jahreszeit";
import type { Ort } from "./orte";
import { useSpeicher } from "./speicher";
import type { Wanderung } from "./wanderungen";

/** Ein Vorhaben. Ohne Ort, Wanderung und Idee ist es ein eigener Eintrag. */
export type Vorhaben = {
  name: string;
  detail?: string;
  saison: Saison | "immer";
  notiz?: string;
  /** Datum, an dem es abgehakt wurde */
  erledigt?: string;
  ort?: Ort;
  /** Beim Merken war der Ort schon besucht. Dann zählt nur das Häkchen in der Liste. */
  wieder?: boolean;
  /** Kennung der Wanderung, dazu die Werte für die Übersicht */
  wanderung?: { id: string; meter: number; auf: number; kantone?: string[] };
  idee?: { reise: Reise; tage: Idee };
};

export const useMerkliste = () =>
  useSpeicher<Vorhaben>(
    "maply.merkliste",
    (v) =>
      typeof v.name === "string" &&
      (v.saison === "immer" || Object.hasOwn(SAISONS, v.saison)) &&
      (!v.ort || istOrt(v.ort)) &&
      (!v.wanderung || typeof v.wanderung.id === "string") &&
      (!v.idee || (Array.isArray(v.idee.tage) && v.idee.tage.flat().every(istOrt))),
  );

export const vorhabenOrt = (ort: Ort, wieder: boolean): Vorhaben => ({
  name: ort.name ?? ort.typ,
  detail: ort.typ,
  saison: ort.art === "ski" ? "winter" : (ort.hoehe ?? 0) > 1500 || ort.art === "huette" ? "sommer" : "immer",
  ort,
  wieder,
});

export const vorhabenWanderung = (w: Wanderung, name: string): Vorhaben => ({
  name,
  detail: `${w.route}, beste Zeit: ${besteZeit(w.hoch)}`,
  saison: schneefrei(w.hoch, "winter") ? "immer" : schneefrei(w.hoch, "fruehling") ? "fruehling" : "sommer",
  wanderung: { id: w.id, meter: w.meter, auf: w.auf, kantone: w.kantone },
});
