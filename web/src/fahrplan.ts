/** Fahrplan von transport.opendata.ch, ohne Schlüssel und nur auf Wunsch abgefragt */
const DIENST = "https://transport.opendata.ch/v1";

export type Ziel = { lon: number; lat: number };
export type Haltestelle = { id: string; name: string; meter: number; mittel: string };
export type Verbindung = {
  /** JJJJ-MM-TTThh:mm in Schweizer Zeit */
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

async function frage<T>(pfad: string, angaben: Record<string, string>, signal: AbortSignal): Promise<T> {
  const antwort = await fetch(`${DIENST}/${pfad}?${new URLSearchParams(angaben)}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  const daten = await antwort.json();
  const fehler: string | undefined = daten.errors?.[0]?.message;
  if (fehler) throw new Error(fehler);
  if (!antwort.ok) throw new Error(`Fahrplan: HTTP ${antwort.status}`);
  return daten;
}

/** Von jedem Verkehrsmittel die nächste Haltestelle, nach Entfernung */
export async function haltestellenBei({ lon, lat }: Ziel, signal: AbortSignal): Promise<Haltestelle[]> {
  // Der Dienst nennt die Breite x und die Länge y.
  const { stations } = await frage<{
    stations: { id: string | null; name: string; icon: string | null; distance: number | null }[];
  }>("locations", { x: String(lat), y: String(lon), type: "station" }, signal);
  const gesehen = new Set<string>();
  return stations
    .flatMap((s) =>
      s.id && s.name
        ? [{ id: s.id, name: s.name, meter: s.distance ?? 0, mittel: SYMBOLE[s.icon ?? ""] ?? (/schiff|bateau|battello/i.test(s.name) ? "Schiff" : "Haltestelle") }]
        : [],
    )
    .sort((a, b) => a.meter - b.meter)
    .filter((h) => !gesehen.has(h.mittel) && gesehen.add(h.mittel));
}

/** Ein Bahnhof in Gehdistanz geht vor, sonst die nächste Haltestelle. */
export const besteHaltestelle = (halte: Haltestelle[]): Haltestelle | undefined =>
  halte.find((h) => h.mittel === "Zug" && h.meter <= 1000) ?? halte[0];

export async function verbindungen(von: string, nach: string, wann: string, signal: AbortSignal): Promise<Verbindung[]> {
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

/** Rechnet auf einer Uhrzeit wie `2026-12-26T07:02` weiter, unabhängig von der Zeitzone des Geräts. */
/** Morgen um acht, in der Zeit des Geräts */
export const morgen = () => `${new Date(Date.now() + 86_400_000).toLocaleDateString("sv")}T08:00`;

export const spaeter = (wann: string, minuten: number) =>
  new Date(Date.parse(`${wann}:00Z`) + minuten * 60_000).toISOString().slice(0, 16);
