import { useEffect, useMemo, useRef, useState } from "react";
import { GRUNDKARTEN, type Grundkarte, speicherbareIn } from "./ebenen";
import { landVon } from "./kantone";
import { type Gespeichert, gespeicherteKarte, kachelnUm, speichereKarte, vergissKarte } from "./kartenspeicher";
import { alsDatum } from "./speicher";
import { linieVon, type Wanderung } from "./wanderungen";

const megabyte = (bytes: number) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;
/** Erfahrungswert für eine Kachel der Landeskarte */
const KACHEL = 25_000;

/** Die Karte rund um eine Tour, für unterwegs ohne Empfang */
export function Unterwegskarte({ w, karte: gewuenscht }: { w: Wanderung; karte: Grundkarte }) {
  const land = landVon(w.kantone[0]) ?? "ch";
  const karte = speicherbareIn(land, gewuenscht);
  const [da, setDa] = useState<Gespeichert>();
  const [anteil, setAnteil] = useState<number>();
  const [fehler, setFehler] = useState("");
  const abbruch = useRef<AbortController>(undefined);
  const adressen = useMemo(() => kachelnUm(land, linieVon(w), karte), [w, land, karte]);

  useEffect(() => {
    gespeicherteKarte(w.id).then(setDa, (e) => console.error("Kartenspeicher", e));
    return () => abbruch.current?.abort();
  }, [w]);

  const speichere = async () => {
    const lauf = (abbruch.current = new AbortController());
    setFehler("");
    setAnteil(0);
    try {
      setDa(await speichereKarte(w.id, karte, adressen, lauf.signal, setAnteil));
    } catch (e) {
      if (lauf.signal.aborted) return;
      console.error("Kartenspeicher", e);
      setFehler(
        e instanceof DOMException && e.name === "QuotaExceededError"
          ? "Auf diesem Gerät ist zu wenig Platz für die Karte."
          : "Die Karte liess sich nicht ganz laden. Prüf deinen Empfang und versuch es noch einmal.",
      );
    } finally {
      setAnteil(undefined);
    }
  };
  const { name } = GRUNDKARTEN[land][karte]!;
  return (
    <section aria-labelledby="unterwegskarte">
      <h3 id="unterwegskarte">Karte ohne Empfang</h3>
      {da ? (
        <p>
          {GRUNDKARTEN[land][da.karte]?.name ?? "Eine Karte"} vom {alsDatum(da.stand)} ist auf diesem Gerät ({megabyte(da.bytes)}).
        </p>
      ) : (
        <p>Speichert die {name} rund um diese Tour auf dem Gerät, ungefähr {megabyte(adressen.length * KACHEL)}.</p>
      )}
      {anteil !== undefined && (
        <progress value={anteil} aria-label="Karte wird gespeichert">
          {Math.round(anteil * 100)} %
        </progress>
      )}
      {fehler && (
        <p role="alert" className="warnung">
          {fehler}
        </p>
      )}
      <div className="knoepfe">
        {anteil !== undefined ? (
          <button type="button" onClick={() => abbruch.current?.abort()}>
            Abbrechen
          </button>
        ) : (
          <button type="button" onClick={speichere}>
            {da ? "Karte erneuern" : "Karte speichern"}
          </button>
        )}
        {da && anteil === undefined && (
          <button type="button" onClick={() => vergissKarte(w.id).then(() => setDa(undefined))}>
            Vom Gerät löschen
          </button>
        )}
      </div>
    </section>
  );
}
