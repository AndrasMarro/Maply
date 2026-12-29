import { useEffect, useState } from "react";
import { BEKANNTE_EBENEN, type Ebene, type Grundkarte, GRUNDKARTEN } from "./ebenen";
import { landVon } from "./kantone";
import { GANZE_KARTE, liegtIn } from "./land";
import { ALLE_ARTEN, type Art, ARTEN } from "./orte";
import { THEMEN, type Thema } from "./thema";

export type Mitte = { name: string; lon: number; lat: number };

export const UMKREISE = [1, 2, 5, 10, 20, 50];

export type Auswahl = {
  arten: Art[];
  nurText: boolean;
  /** 0 = das ganze Land */
  km: number;
  mitte?: Mitte;
  /** Kürzel des Kantons oder Bundeslands, ohne Angabe das ganze Land */
  kanton?: string;
  grundkarte: Grundkarte;
  ebenen: Ebene[];
  thema: Thema;
};

const START: Auswahl = {
  arten: ALLE_ARTEN.filter((a) => a === "advent" || ARTEN[a].datei === "orte"),
  nurText: false,
  km: 0,
  grundkarte: "landeskarte",
  ebenen: ["routen", "ubahn"],
  thema: "auto",
};

/** Arten, die es in der ersten Version noch nicht gab */
const SPAETER: Art[] = ["erlebnis", "natur", "ski", "advent", "kirche", "staat", "lost"];

const SCHLUESSEL = "maply.auswahl";

/** Übernimmt nur, was diese Version kennt. Alles andere bekommt den Startwert. */
function lies(): Auswahl {
  try {
    const g = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "{}");
    const m = g.mitte;
    // Eine Art, die der gespeicherte Stand nicht kennt, erscheint wie beim ersten Besuch.
    const kennt = (a: Art) => (Array.isArray(g.kennt) ? g.kennt.includes(a) : !SPAETER.includes(a));
    const mitte = typeof m?.name === "string" && Number.isFinite(m.lon) && Number.isFinite(m.lat) && liegtIn(GANZE_KARTE, m) ? m : undefined;
    return {
      arten: Array.isArray(g.arten)
        ? ALLE_ARTEN.filter((a) => g.arten.includes(a) || (!kennt(a) && START.arten.includes(a)))
        : START.arten,
      nurText: g.nurText === true,
      km: mitte && UMKREISE.includes(g.km) ? g.km : 0,
      mitte,
      kanton: landVon(g.kanton) ? g.kanton : undefined,
      grundkarte: Object.values(GRUNDKARTEN).some((k) => Object.hasOwn(k, g.grundkarte)) ? g.grundkarte : START.grundkarte,
      ebenen: Array.isArray(g.ebenen)
        ? BEKANNTE_EBENEN.filter((e) => g.ebenen.includes(e) || (e === "ubahn" && !g.kennt?.includes?.("ubahn")))
        : ([...START.ebenen, ...(g.wege === true ? ["wege"] : [])] as Ebene[]),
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
      localStorage.setItem(SCHLUESSEL, JSON.stringify({ ...auswahl, kennt: [...ALLE_ARTEN, "ubahn"] }));
    } catch {
      // Privater Modus oder Speicher voll: Die Auswahl gilt dann nur für diesen Besuch.
    }
  }, [auswahl]);
  const aendere = (teil: Partial<Auswahl>) => setAuswahl((a) => ({ ...a, ...teil }));
  return [auswahl, aendere] as const;
}
