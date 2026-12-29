import { marktzeit } from "./advent";
import type { Art, Ort } from "./orte";

export const SAISONS = { winter: "Winter", fruehling: "Frühling", sommer: "Sommer", herbst: "Herbst" } as const;
export type Saison = keyof typeof SAISONS;
export const ALLE_SAISONS = Object.keys(SAISONS) as Saison[];

/** Die Jahreszeit eines Monats: Dezember bis Februar ist Winter, danach je drei Monate. */
export const jetzt = (tag = new Date()): Saison => ALLE_SAISONS[Math.floor(((tag.getMonth() + 1) % 12) / 3)];

/**
 * So hoch liegt meist kein Schnee mehr. Faustregel, kein Ersatz für den Schneebericht.
 * ponytail: gleiche Grenze für die ganze Schweiz, mit Schneedaten von MeteoSchweiz in Phase 3 genauer.
 */
const SCHNEEFREI: Record<Saison, number> = { winter: 1100, fruehling: 1500, sommer: 9000, herbst: 2300 };

export const schneefrei = (hoechster: number, saison: Saison) => hoechster <= SCHNEEFREI[saison];

export const besteZeit = (hoechster: number) =>
  schneefrei(hoechster, "winter")
    ? "das ganze Jahr"
    : schneefrei(hoechster, "fruehling")
      ? "April bis November"
      : schneefrei(hoechster, "herbst")
        ? "Juni bis Oktober"
        : "Juli bis September";

/** Was in welcher Jahreszeit mehr oder weniger reizt. Ohne Eintrag 1, mit 0 kommt es nicht vor. */
const REIZ: Record<Saison, Partial<Record<Art, number>>> = {
  winter: { advent: 5, ski: 6, museum: 1.6, burg: 1.2, huette: 0.3, natur: 0.5, aussicht: 0.7, ruine: 0.6, lost: 0.6 },
  fruehling: { advent: 0, ski: 0, natur: 1.6, burg: 1.3, huette: 0.4 },
  sommer: { advent: 0, ski: 0, natur: 2, huette: 2, aussicht: 1.3, museum: 0.7 },
  herbst: { advent: 0, ski: 0, aussicht: 1.7, burg: 1.3, ruine: 1.3, huette: 1.2 },
};

/** Hochalpines gehört auch im Sommer nicht in einen zufälligen Vorschlag. Skigebiete liegen immer hoch. */
export function saisonReiz(o: Ort, saison: Saison) {
  if (o.art === "advent" && marktzeit(o.dauer).vorbei) return 0;
  const hoehe = o.hoehe ?? (o.art === "huette" ? 1800 : 0);
  if (o.art !== "ski" && (hoehe > 2500 || !schneefrei(hoehe, saison))) return 0;
  return REIZ[saison][o.art] ?? 1;
}
