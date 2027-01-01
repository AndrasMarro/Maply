import liste from "./festungen.json" with { type: "json" };
import type { Land } from "./land";

/**
 * Offene Tage: einzelne Daten, oder eine Zeitspanne mit Wochentagen (0 ist Sonntag). `nte: [1, 3]` heisst am
 * ersten und dritten solchen Tag im Monat. Spannen ohne Jahr («04-01») gelten jedes Jahr.
 */
export type Regel = { daten: string[] } | { von: string; bis: string; tage?: number[]; nte?: number[] };

export const WIE = {
  frei: "Ohne Anmeldung",
  fuehrung: "Mit Führung",
  anmeldung: "Mit Anmeldung",
  gruppe: "Für Gruppen nach Absprache",
  zu: "Zurzeit geschlossen",
};

/** Von Hand gepflegt, `festungen.json` steht im Frühling zur Kontrolle an. */
export type Festung = {
  /** Kennung des Orts in den Daten */
  id: string;
  land: Land;
  name: string;
  ort: string;
  wie: keyof typeof WIE;
  wann: string;
  /** Fehlt, wenn die Betreiber keine festen Tage nennen */
  regeln?: Regel[];
  uhr?: string;
  preis?: string;
  web: string;
};

export const STAND = liste.stand;
export const FESTUNGEN = liste.festungen as Festung[];
export const festungAn = (id: string) => FESTUNGEN.find((f) => f.id === id);

function gilt(r: Regel, tag: string) {
  if ("daten" in r) return r.daten.includes(tag);
  const wann = tag.slice(-r.von.length);
  // Der Winter geht über das Jahresende.
  const drin = r.von <= r.bis ? wann >= r.von && wann <= r.bis : wann >= r.von || wann <= r.bis;
  const d = new Date(`${tag}T00:00Z`);
  return (
    drin &&
    (!r.tage || r.tage.includes(d.getUTCDay())) &&
    (!r.nte || r.nte.includes(Math.ceil(d.getUTCDate() / 7)))
  );
}

export const offenAm = (f: Festung, tag: string) => Boolean(f.regeln?.some((r) => gilt(r, tag)));

/** Der nächste offene Tag ab `heute` (JJJJ-MM-TT), höchstens ein Jahr voraus */
export function naechsterTag(f: Festung, heute: string) {
  const beginn = Date.parse(heute);
  for (let i = 0; i <= 366; i++) {
    const tag = new Date(beginn + i * 86_400_000).toISOString().slice(0, 10);
    if (offenAm(f, tag)) return tag;
  }
}

/** «heute», «morgen» oder «Samstag, 2. Januar» */
export function tagName(tag: string, heute: string) {
  const inTagen = (Date.parse(tag) - Date.parse(heute)) / 86_400_000;
  if (inTagen < 2) return inTagen ? "morgen" : "heute";
  return new Date(`${tag}T00:00Z`).toLocaleDateString("de-CH", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(tag.slice(0, 4) !== heute.slice(0, 4) && { year: "numeric" }),
  });
}
