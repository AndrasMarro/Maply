import { useEffect, useState } from "react";
import { type Grundkarte, GRUNDKARTEN } from "./ebenen";
import { ALLE_ARTEN, type Art, ARTEN } from "./orte";
import { THEMEN, type Thema } from "./thema";

export type Mitte = { name: string; lon: number; lat: number };

export const UMKREISE = [5, 10, 20, 50];

export type Auswahl = {
  arten: Art[];
  nurText: boolean;
  /** 0 = ganze Schweiz */
  km: number;
  mitte?: Mitte;
  grundkarte: Grundkarte;
  wege: boolean;
  thema: Thema;
};

const START: Auswahl = {
  arten: ALLE_ARTEN.filter((a) => ARTEN[a].datei === "orte"),
  nurText: false,
  km: 0,
  grundkarte: "landeskarte",
  wege: false,
  thema: "auto",
};

const SCHLUESSEL = "maply.auswahl";

/** Übernimmt nur, was diese Version kennt. Alles andere bekommt den Startwert. */
function lies(): Auswahl {
  try {
    const g = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "{}");
    const m = g.mitte;
    const mitte = typeof m?.name === "string" && Number.isFinite(m.lon) && Number.isFinite(m.lat) ? m : undefined;
    return {
      arten: Array.isArray(g.arten) ? ALLE_ARTEN.filter((a) => g.arten.includes(a)) : START.arten,
      nurText: g.nurText === true,
      km: mitte && UMKREISE.includes(g.km) ? g.km : 0,
      mitte,
      grundkarte: Object.hasOwn(GRUNDKARTEN, g.grundkarte) ? g.grundkarte : START.grundkarte,
      wege: g.wege === true,
      thema: THEMEN.includes(g.thema) ? g.thema : START.thema,
    };
  } catch {
    return START;
  }
}

/** Die Auswahl bleibt auf diesem Gerät gespeichert. */
export function useAuswahl() {
  const [auswahl, setAuswahl] = useState(lies);
  useEffect(() => {
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(auswahl));
    } catch {
      // Privater Modus oder Speicher voll: Die Auswahl gilt dann nur für diesen Besuch.
    }
  }, [auswahl]);
  const aendere = (teil: Partial<Auswahl>) => setAuswahl((a) => ({ ...a, ...teil }));
  return [auswahl, aendere] as const;
}
