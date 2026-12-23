import { useEffect, useState } from "react";
import type { Mitte } from "./auswahl";
import { type Besuche, heute } from "./besucht";
import { draw_trip } from "./core/core";
import { ALLE_ARTEN, hatText, type Ort, ortMitKennung } from "./orte";

export const REISEN = {
  nah: "In der Nähe",
  tag: "Tages\u00adausflug",
  wochenende: "Wochen\u00adende",
} as const;
export type Reise = keyof typeof REISEN;

/** Pro Tag die Orte in der Reihenfolge, in der sie am nächsten beieinander liegen */
export type Idee = Ort[][];

const SCHLUESSEL = "maply.ausflug";
/** So viele gezogene Orte merkt sich die App, damit nicht bald wieder dieselben kommen. */
const GEDAECHTNIS = 400;

type Stand = { datum: string; ideen: Partial<Record<Reise, string[][]>>; gesehen: string[] };

const texte = (l: unknown): l is string[] => Array.isArray(l) && l.every((x) => typeof x === "string");

/** Jeden Tag liegen die Karten wieder verdeckt da. */
function lies(): Stand {
  const stand: Stand = { datum: heute(), ideen: {}, gesehen: [] };
  try {
    const g = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "{}");
    if (texte(g.gesehen)) stand.gesehen = g.gesehen;
    if (g.datum === stand.datum) {
      for (const r of Object.keys(REISEN) as Reise[]) {
        if (Array.isArray(g.ideen?.[r]) && g.ideen[r].every(texte)) stand.ideen[r] = g.ideen[r];
      }
    }
  } catch {
    // Unlesbar: Dann beginnt es von vorn.
  }
  return stand;
}

/** Bekannte Orte kommen öfter, unbekannte bleiben möglich. */
const reiz = (o: Ort) => (o.wiki ? 3 + Math.min(o.rang ?? 1, 25) : hatText(o) || o.web ? 1 : 0.2);

/** Hochalpines gehört nicht in einen zufälligen Vorschlag, im Winter auch die mittleren Lagen nicht. */
function zuHoch(o: Ort, monat = new Date().getMonth()) {
  const winter = monat >= 10 || monat <= 3;
  return (o.hoehe ?? (o.art === "huette" ? 1800 : 0)) > (winter ? 1200 : 2000);
}

export function zieheIdee(reise: Reise, alle: Ort[], besuche: Besuche, gesehen: string[], mitte?: Mitte): Idee {
  const orte = alle.filter((o) => o.name && !besuche[o.id] && !zuHoch(o));
  const alt = new Set(gesehen);
  const lonlat = new Float64Array(orte.length * 2);
  orte.forEach((o, i) => lonlat.set([o.lon, o.lat], i * 2));
  const gewicht = Float64Array.from(orte, (o) => reiz(o) * (alt.has(o.id) ? 0.02 : 1));
  const arten = Uint8Array.from(orte, (o) => ALLE_ARTEN.indexOf(o.art));
  const zug = (anzahl: number, radius: number, gebiet: number[] = []): Ort[] => {
    const zufall = Float64Array.from({ length: anzahl }, Math.random);
    return Array.from(draw_trip(lonlat, gewicht, arten, Float64Array.from(gebiet), radius, zufall), (i) => orte[i]);
  };

  if (reise === "nah") {
    if (!mitte) return [];
    let bisher: Ort[] = [];
    // Ist die nächste Umgebung schon bekannt, sucht die App weiter aussen.
    for (const km of [8, 20, 50]) {
      const orte = zug(3, 2500, [mitte.lon, mitte.lat, 0, km * 1000]);
      if (orte.some((o) => !alt.has(o.id))) return [orte];
      if (!bisher.length) bisher = orte;
    }
    return bisher.length ? [bisher] : [];
  }

  let beste: Idee = [];
  const anzahl = (idee: Idee) => idee.flat().length;
  const ziel = reise === "tag" ? 4 : 6;
  // Abgelegene Orte haben wenig Nachbarn. Ein paar Versuche genügen für einen vollen Ausflug.
  for (let i = 0; i < 25 && anzahl(beste) < ziel; i++) {
    const erster = zug(reise === "tag" ? 4 : 3, 4000);
    const start = erster[0];
    if (!start) break;
    const idee = [erster];
    if (reise === "wochenende") {
      // Mindestens 12 km weiter, so überschneiden sich die beiden Tage nicht.
      const zweiter = zug(3, 4000, [start.lon, start.lat, 12_000, 30_000]);
      if (!zweiter.length) continue;
      idee.push(zweiter);
    }
    if (anzahl(idee) > anzahl(beste)) beste = idee;
  }
  return beste;
}

/** Der bekannteste Ort gibt dem Ausflug Namen und Bild. */
export const hoehepunkt = (idee: Idee) => idee.flat().reduce((a, b) => (reiz(b) > reiz(a) ? b : a));

export const seltenheit = ({ rang = 0 }: Ort) => (rang >= 7 ? "Berühmt" : rang >= 4 ? "Sehenswert" : "Geheimtipp");

export function useAusflug(bereit: boolean) {
  const [stand, setStand] = useState(lies);
  const [aktiv, setAktiv] = useState<Reise>();
  useEffect(() => {
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(stand));
    } catch {
      // Ohne Speicher sind die Karten beim nächsten Besuch einfach neu.
    }
  }, [stand]);

  const idee = (reise: Reise): Idee | undefined => {
    if (!bereit) return;
    // Orte aus ausgeschalteten Ebenen sind nicht geladen und fallen weg.
    const tage = stand.ideen[reise]?.map((tag) => tag.flatMap((id) => ortMitKennung(id) ?? [])).filter((t) => t.length);
    return tage?.length ? tage : undefined;
  };
  const merke = (reise: Reise, neu: Idee) => {
    const kennungen = neu.map((tag) => tag.map((o) => o.id));
    setStand((s) => ({
      ...s,
      ideen: { ...s.ideen, [reise]: kennungen },
      gesehen: [...s.gesehen, ...kennungen.flat()].slice(-GEDAECHTNIS),
    }));
  };
  return { stand, idee, merke, aktiv, setAktiv };
}
