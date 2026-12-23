import { useEffect, useRef, useState } from "react";
import {
  besteHaltestelle,
  type Haltestelle,
  haltestellenBei,
  spaeter,
  type Verbindung,
  verbindungen,
  type Ziel,
} from "./fahrplan";
import { distanz } from "./Ortskarte";
import { dauer } from "./wanderungen";

const STARTORT = "maply.startort";
const lies = () => {
  try {
    return localStorage.getItem(STARTORT) ?? "";
  } catch {
    return "";
  }
};

/** Morgen um acht, in der Zeit des Geräts */
const morgen = () => `${new Date(Date.now() + 86_400_000).toLocaleDateString("sv")}T08:00`;
const uhr = (wann: string) => wann.slice(11, 16);
const PAUSE = 60;

const MIT: Record<string, string> = {
  Zug: "Mit dem Zug",
  Bus: "Nur mit dem Bus",
  Tram: "Mit dem Tram",
  Seilbahn: "Mit der Seilbahn",
  Schiff: "Mit dem Schiff",
};

function satz({ mittel, name, meter }: Haltestelle) {
  if (meter > 3000) return `Hierher fährt nichts. Am nächsten ist ${name}, ${distanz(meter)} entfernt.`;
  return `${MIT[mittel] ?? "Mit dem öffentlichen Verkehr"} bis ${name}, ${distanz(meter)} entfernt.`;
}

type Props = {
  ziel: Ziel;
  /** Wo die Rückreise beginnt, wenn die Wanderung anderswo endet */
  ende?: Ziel;
  /** Gehzeit in Minuten, für die Rückreise */
  gehzeit?: number;
  /** Bei mehreren Tagen lässt sich die Rückreise nicht aus der Ankunft berechnen. */
  ohneRueckreise?: boolean;
};

export function Anreise({ ziel, ende, gehzeit, ohneRueckreise }: Props) {
  const [halte, setHalte] = useState<Haltestelle[] | "fehler">();
  const [von, setVon] = useState(lies);
  const [wann, setWann] = useState(morgen);
  const [hin, setHin] = useState<Verbindung[]>();
  const [zurueck, setZurueck] = useState<{ ab: string; von: string; liste: Verbindung[] }>();
  const [zustand, setZustand] = useState<"ruht" | "sucht" | string>("ruht");
  const lauf = useRef<AbortController>(undefined);

  useEffect(() => {
    const abbruch = new AbortController();
    setHalte(undefined);
    setHin(undefined);
    setZurueck(undefined);
    setZustand("ruht");
    // Wer schnell durch Orte blättert, soll den Dienst nicht mit Anfragen überhäufen.
    const warten = setTimeout(() => {
      haltestellenBei(ziel, abbruch.signal).then(setHalte, (e) => {
        if (abbruch.signal.aborted) return;
        console.error("Haltestellen", e);
        setHalte("fehler");
      });
    }, 400);
    return () => {
      clearTimeout(warten);
      abbruch.abort();
      lauf.current?.abort();
    };
  }, [ziel.lon, ziel.lat]);

  const bei = Array.isArray(halte) ? besteHaltestelle(halte) : undefined;

  const frage = async (suche: (signal: AbortSignal) => Promise<void>) => {
    lauf.current?.abort();
    const abbruch = (lauf.current = new AbortController());
    setZustand("sucht");
    try {
      await suche(abbruch.signal);
      setZustand("ruht");
    } catch (e) {
      if (abbruch.signal.aborted) return;
      console.error("Fahrplan", e);
      setZustand("Der Fahrplan antwortet nicht. Prüf Datum und Startort oder versuch es später noch einmal.");
    }
  };
  const sucheHin = () =>
    frage(async (signal) => {
      setHin(undefined);
      setZurueck(undefined);
      try {
        localStorage.setItem(STARTORT, von.trim());
      } catch {
        // Dann tippt man den Startort beim nächsten Mal neu.
      }
      setHin(await verbindungen(von.trim(), bei!.id, wann, signal));
    });
  const sucheZurueck = (erste: Verbindung) =>
    frage(async (signal) => {
      const start = ende ? besteHaltestelle(await haltestellenBei(ende, signal)) : bei;
      if (!start) throw new Error("Keine Haltestelle am Ende");
      const ab = spaeter(erste.an, (gehzeit ?? 60) + PAUSE);
      setZurueck({ ab, von: start.name, liste: await verbindungen(start.id, von.trim(), ab, signal) });
    });

  return (
    <section aria-labelledby="anreise">
      <h3 id="anreise">Anreise</h3>
      {halte === undefined && <p role="status">Haltestellen werden gesucht …</p>}
      {halte === "fehler" && <p>Die Haltestellen lassen sich gerade nicht abfragen.</p>}
      {Array.isArray(halte) && !bei && <p>In der Nähe gibt es keine Haltestelle.</p>}
      {bei && Array.isArray(halte) && (
        <>
          <p>{satz(bei)}</p>
          {halte.length > 1 && (
            <p className="leise">
              Auch:{" "}
              {halte
                .filter((h) => h !== bei && h.meter < 5000)
                .map((h) => `${h.mittel} ${h.name} (${distanz(h.meter)})`)
                .join(", ") || "nichts weiter in der Nähe"}
            </p>
          )}
          <form
            className="fahrplan"
            onSubmit={(e) => {
              e.preventDefault();
              sucheHin();
            }}
          >
            <label>
              Von
              <input
                type="text"
                required
                placeholder="Bahnhof, zum Beispiel Bern"
                value={von}
                onChange={(e) => setVon(e.target.value)}
              />
            </label>
            <label>
              Abfahrt
              <input type="datetime-local" required value={wann} onChange={(e) => setWann(e.target.value)} />
            </label>
            <button type="submit">Verbindungen suchen</button>
          </form>
          <p role="status">{zustand === "sucht" ? "Fahrplan wird abgefragt …" : zustand !== "ruht" && zustand}</p>
          {hin && <Fahrten liste={hin} leer={`Von «${von}» findet der Fahrplan nichts. Schreib den Bahnhof aus.`} />}
          {hin?.[0] && !zurueck && !ohneRueckreise && zustand !== "sucht" && (
            <button type="button" className="textknopf" onClick={() => sucheZurueck(hin[0])}>
              Rückreise dazu suchen
            </button>
          )}
          {zurueck && (
            <>
              <h4>Rückreise ab {zurueck.von}</h4>
              <p className="leise">
                Ab {uhr(zurueck.ab)}, gerechnet mit der ersten Verbindung, {dauer(gehzeit ?? 60)}{" "}
                {gehzeit ? "Gehzeit" : "Aufenthalt"} und einer Stunde Pause
              </p>
              <Fahrten liste={zurueck.liste} leer="Für diese Zeit gibt es keine Rückfahrt mehr. Fahr früher los." />
            </>
          )}
          <p className="leise">
            Fahrplan:{" "}
            <a href="https://transport.opendata.ch/" target="_blank" rel="noopener">
              transport.opendata.ch
            </a>
            . Entfernungen sind Luftlinien.
          </p>
        </>
      )}
    </section>
  );
}

function Fahrten({ liste, leer }: { liste: Verbindung[]; leer: string }) {
  if (!liste.length) return <p>{leer}</p>;
  return (
    <ul className="fahrten">
      {liste.map((v) => (
        <li key={v.ab + v.an}>
          <strong>
            {uhr(v.ab)} – {uhr(v.an)}
          </strong>
          <span>{dauer(v.minuten)}</span>
          <small>
            {v.fahrten.map((f) => (f.mittel === "Zug" ? f.linie : `${f.mittel} ${f.linie}`)).join(", ")}
            {v.umsteigen ? `, ${v.umsteigen}-mal umsteigen` : ", direkt"}
          </small>
        </li>
      ))}
    </ul>
  );
}
