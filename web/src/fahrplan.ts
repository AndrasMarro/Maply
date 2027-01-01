import { luftlinie } from "./kern";
import { LAENDER, LAND, landBei, type Land } from "./land";

/** Beide Fahrpläne brauchen keinen Schlüssel. Verbindungen fragt Maply nur auf Wunsch ab. */
const DIENST = "https://transport.opendata.ch/v1";
const SCHWEIZER = { name: "transport.opendata.ch", adresse: "https://transport.opendata.ch/", beispiel: "Bern" };
const TRANSITOUS = "https://api.transitous.org/api";
export const FAHRPLAN: Record<Land, { name: string; adresse: string; beispiel: string }> = {
  ch: SCHWEIZER,
  // Die Busse in Liechtenstein stehen im Schweizer Fahrplan.
  li: { ...SCHWEIZER, beispiel: "Sargans" },
  at: { name: "Transitous", adresse: "https://transitous.org/sources/", beispiel: "Salzburg" },
};
/** Welcher Fahrplan für ein Ziel gilt */
export const fahrplanland = (ziel: Ziel): Land => landBei(ziel) ?? (ziel.lon < 9.7 ? "ch" : LAND);

export type Ziel = { lon: number; lat: number };
export type Haltestelle = { id: string; name: string; meter: number; mittel: string };
export type Verbindung = {
  /** JJJJ-MM-TTThh:mm in der Zeit vor Ort */
  ab: string;
  an: string;
  minuten: number;
  umsteigen: number;
  fahrten: { mittel: string; linie: string }[];
};

const SYMBOLE: Record<string, string> = {
  train: "Zug",
  bus: "Bus",
  tram: "Tram",
  cableway: "Seilbahn",
  ship: "Schiff",
  boat: "Schiff",
};

/** Kürzel der Verkehrsmittel. Alles andere (IC, IR, RE, S …) sind Züge. */
const mittel = (kuerzel: string) =>
  /^(B|BN|BP|EV|EXB|KB|NFB|TXB)$/.test(kuerzel)
    ? "Bus"
    : kuerzel === "T"
      ? "Tram"
      : kuerzel === "M"
        ? "Metro"
        : /^(BAT|FAE|KAT)$/.test(kuerzel)
          ? "Schiff"
          : /^(GB|PB|LB|SL|FUN|ASC)$/.test(kuerzel)
            ? "Seilbahn"
            : /^(RUB|TX)$/.test(kuerzel)
              ? "Rufbus"
              : "Zug";

async function frage<T>(pfad: string, angaben: Record<string, string>, signal: AbortSignal, dienst = DIENST): Promise<T> {
  const antwort = await fetch(`${dienst}/${pfad}?${new URLSearchParams(angaben)}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  const daten = await antwort.json();
  const fehler: string | undefined = daten.errors?.[0]?.message;
  if (fehler) throw new Error(fehler);
  if (!antwort.ok) throw new Error(`Fahrplan: HTTP ${antwort.status}`);
  return daten;
}

/** Von jedem Verkehrsmittel die nächste Haltestelle, nach Entfernung */
export async function haltestellenBei(ziel: Ziel, signal: AbortSignal): Promise<Haltestelle[]> {
  const alle = await (fahrplanland(ziel) === "at" ? halteInOesterreich : halteInDerSchweiz)(ziel, signal);
  const gesehen = new Set<string>();
  return alle.sort((a, b) => a.meter - b.meter).filter((h) => !gesehen.has(h.mittel) && gesehen.add(h.mittel));
}

export const verbindungen = (land: Land, von: string, nach: string, wann: string, signal: AbortSignal) =>
  (land === "at" ? inOesterreich : inDerSchweiz)(von, nach, wann, signal);

/** Bezeichnungen bei Transitous. Was hier fehlt, ist ein Zug. */
const FAHRZEUGE: Record<string, string> = {
  BUS: "Bus",
  COACH: "Bus",
  TRAM: "Tram",
  SUBWAY: "U-Bahn",
  METRO: "U-Bahn",
  FERRY: "Schiff",
  FUNICULAR: "Seilbahn",
  AERIAL_LIFT: "Seilbahn",
  AREAL_LIFT: "Seilbahn",
  CABLE_CAR: "Seilbahn",
  ODM: "Rufbus",
  FLEX: "Rufbus",
  RIDE_SHARING: "Mitfahrt",
};

const STARTORT = "maply.startort";
/** Der Bahnhof, von dem man meistens losfährt. Er bleibt auf diesem Gerät. */
export const startort = () => {
  try {
    return localStorage.getItem(STARTORT) ?? "";
  } catch {
    return "";
  }
};
export const merkeStartort = (von: string) => {
  try {
    localStorage.setItem(STARTORT, von);
  } catch {
    // Dann tippt man den Startort beim nächsten Mal neu.
  }
};

type Bahnhof = Ziel & { name: string };
const schlicht = (s: string) => s.normalize("NFD").replace(/[^a-z ]/gi, "").toLowerCase();

/** Wo ein Bahnhof liegt, dessen Namen jemand eingetippt hat */
export async function bahnhof(name: string, signal: AbortSignal): Promise<Bahnhof | undefined> {
  const worte = schlicht(name).split(" ").filter(Boolean);
  const genau = (b: Bahnhof) => worte.every((w) => schlicht(b.name).includes(w));
  type Station = { id: string | null; name: string; coordinate: { x: number | null; y: number | null } };
  const { stations } = await frage<{ stations: Station[] }>("locations", { query: name, type: "station" }, signal);
  const schweizer = stations
    .flatMap(({ id, name, coordinate: k }) => (id && k.x && k.y ? [{ name, lon: k.y, lat: k.x }] : []))
    .filter(landBei);
  const treffer = schweizer.find(genau);
  if (treffer) return treffer;
  // Zu «Wien Hütteldorf» findet der Schweizer Fahrplan «Wittnau, Mitteldorf», zu «Genf» aber richtig «Genève».
  const funde = await frage<Bahnhof[]>("v1/geocode", { text: name, type: "STOP", language: "de" }, signal, TRANSITOUS).catch(() => []);
  const uebrige = funde.filter(landBei);
  const { name: voll, lon, lat } = uebrige.find(genau) ?? schweizer[0] ?? uebrige[0] ?? {};
  return voll ? { name: voll, lon, lat } : undefined;
}

/** «IR 15, Bus 101, 1-mal umsteigen» */
export const womit = (v: Verbindung) =>
  v.fahrten.map((f) => (f.mittel === "Zug" ? f.linie : `${f.mittel} ${f.linie}`)).join(", ") +
  (v.umsteigen ? `, ${v.umsteigen}-mal umsteigen` : ", direkt");

/** Die Uhrzeit aus JJJJ-MM-TTThh:mm */
export const uhr = (wann: string) => wann.slice(11, 16);

/** Kennungen von Haltestellen, alles andere hat jemand von Hand eingetippt. */
const kennungen = new Set<string>();

async function halteInOesterreich({ lon, lat }: Ziel, signal: AbortSignal): Promise<Haltestelle[]> {
  // In den Bergen ist die nächste Haltestelle oft weit weg, in der Stadt gäbe es dann zu viele.
  for (const km of [2, 10]) {
    const [b, l] = [km / 111, km / 75];
    const stops = await frage<{ stopId: string; parentId?: string; name: string; lat: number; lon: number; modes?: string[] }[]>(
      "v1/map/stops",
      { min: `${lat - b},${lon + l}`, max: `${lat + b},${lon - l}` },
      signal,
      TRANSITOUS,
    );
    const halte = stops.flatMap((s) => {
      const id = s.parentId ?? s.stopId;
      kennungen.add(id);
      const mittel = new Set((s.modes ?? []).map((m) => FAHRZEUGE[m] ?? "Zug"));
      return [...mittel].map((m) => ({ id, name: s.name, meter: luftlinie({ lon, lat }, s), mittel: m }));
    });
    if (halte.length) return halte;
  }
  return [];
}

async function inOesterreich(von: string, nach: string, wann: string, signal: AbortSignal): Promise<Verbindung[]> {
  type Fund = { type: string; id: string; lat: number; lon: number };
  const finde = async (text: string) => {
    if (kennungen.has(text)) return text;
    // Gleich gute Treffer in Österreich gehen vor.
    const [west, sued, ost, nord] = LAENDER.at.rahmen;
    const funde = await frage<Fund[]>(
      "v1/geocode",
      { text, type: "STOP", language: "de", place: `${(sued + nord) / 2},${(west + ost) / 2}`, placeBias: "1" },
      signal,
      TRANSITOUS,
    );
    return funde[0]?.id;
  };
  const [fromPlace, toPlace] = await Promise.all([finde(von), finde(nach)]);
  if (!fromPlace || !toPlace) return [];
  type Fahrt = { mode: string; startTime: string; endTime: string; displayName?: string; routeShortName?: string };
  const { itineraries } = await frage<{ itineraries: { transfers: number; legs: Fahrt[] }[] }>(
    "v5/plan",
    { fromPlace, toPlace, time: weltzeit(wann), numItineraries: "4", language: "de" },
    signal,
    TRANSITOUS,
  );
  return itineraries.slice(0, 4).flatMap(({ transfers, legs }) => {
    const fahrten = legs.filter((l) => l.mode !== "WALK");
    if (!fahrten.length) return [];
    const [ab, an] = [Date.parse(fahrten[0].startTime), Date.parse(fahrten.at(-1)!.endTime)];
    return {
      ab: ortszeit(ab),
      an: ortszeit(an),
      minuten: Math.round((an - ab) / 60_000),
      umsteigen: transfers,
      fahrten: fahrten.map((l) => ({ mittel: FAHRZEUGE[l.mode] ?? "Zug", linie: l.displayName ?? l.routeShortName ?? "" })),
    };
  });
}

async function halteInDerSchweiz({ lon, lat }: Ziel, signal: AbortSignal): Promise<Haltestelle[]> {
  // Der Dienst nennt die Breite x und die Länge y.
  const { stations } = await frage<{
    stations: { id: string | null; name: string; icon: string | null; distance: number | null }[];
  }>("locations", { x: String(lat), y: String(lon), type: "station" }, signal);
  return stations.flatMap((s) =>
    s.id && s.name
      ? [{ id: s.id, name: s.name, meter: s.distance ?? 0, mittel: SYMBOLE[s.icon ?? ""] ?? (/schiff|bateau|battello/i.test(s.name) ? "Schiff" : "Haltestelle") }]
      : [],
  );
}

/** Ein Bahnhof in Gehdistanz geht vor, sonst die nächste Haltestelle. */
export const besteHaltestelle = (halte: Haltestelle[]): Haltestelle | undefined =>
  halte.find((h) => h.mittel === "Zug" && h.meter <= 1000) ?? halte[0];

async function inDerSchweiz(von: string, nach: string, wann: string, signal: AbortSignal): Promise<Verbindung[]> {
  type Halt = { departure: string | null; arrival: string | null };
  const { connections } = await frage<{
    connections: {
      from: Halt;
      to: Halt;
      duration: string;
      transfers: number;
      sections: { journey: { category: string; number: string | null } | null }[];
    }[];
  }>("connections", { from: von, to: nach, date: wann.slice(0, 10), time: wann.slice(11, 16), limit: "4" }, signal);
  return connections.flatMap((c) => {
    if (!c.from.departure || !c.to.arrival) return [];
    const [, tage, h, m] = c.duration.match(/(\d+)d(\d+):(\d+)/) ?? [];
    return {
      ab: c.from.departure.slice(0, 16),
      an: c.to.arrival.slice(0, 16),
      minuten: Number(tage) * 1440 + Number(h) * 60 + Number(m),
      umsteigen: c.transfers,
      fahrten: c.sections.flatMap(({ journey: j }) =>
        j ? { mittel: mittel(j.category), linie: j.category === "B" ? (j.number ?? "") : `${j.category} ${j.number ?? ""}`.trim() } : [],
      ),
    };
  });
}

/** Millisekunden als Zeit in der Schweiz und in Österreich, in der Form JJJJ-MM-TTThh:mm */
export const ortszeit = (ms: number) =>
  new Date(ms).toLocaleString("sv", { timeZone: "Europe/Zurich" }).slice(0, 16).replace(" ", "T");

/** Umkehrung von `ortszeit`, in der Form, die der Fahrplan verlangt */
function weltzeit(wann: string) {
  const ms = Date.parse(`${wann}:00Z`);
  return new Date(2 * ms - Date.parse(`${ortszeit(ms)}:00Z`)).toISOString();
}

/** Morgen um acht, in der Zeit des Geräts */
export const morgen = () => `${new Date(Date.now() + 86_400_000).toLocaleDateString("sv")}T08:00`;

/** Rechnet auf einer Uhrzeit wie `2026-12-26T07:02` weiter, unabhängig von der Zeitzone des Geräts. */
export const spaeter = (wann: string, minuten: number) =>
  new Date(Date.parse(`${wann}:00Z`) + minuten * 60_000).toISOString().slice(0, 16);
