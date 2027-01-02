import { useEffect, useRef, useState } from "react";
import { merkeStartort, startort } from "./fahrplan";
import { jetzt } from "./jahreszeit";
import type { Ort } from "./orte";
import { KeineRunde, type Runde, sucheRunde } from "./runde";
import { dauer, kilometer } from "./wanderungen";

const DAUERN = [90, 120, 180, 240, 300, 360];

type Props = { bereit: boolean; orte: Ort[]; onRunde: (r: Runde) => void };

/** Bahnhof und Dauer genügen, den Rest baut Maply. */
export function Rundweg({ bereit, orte, onRunde }: Props) {
  const [von, setVon] = useState(startort);
  const [minuten, setMinuten] = useState(180);
  const [gefunden, setGefunden] = useState(false);
  const [zustand, setZustand] = useState<"ruht" | "sucht" | string>("ruht");
  const lauf = useRef<AbortController>(undefined);
  useEffect(() => () => lauf.current?.abort(), []);

  const suche = async () => {
    lauf.current?.abort();
    const abbruch = (lauf.current = new AbortController());
    setZustand("sucht");
    merkeStartort(von.trim());
    try {
      const runde = await sucheRunde(von.trim(), minuten, orte, jetzt(), abbruch.signal);
      if (abbruch.signal.aborted) return;
      onRunde(runde);
      setGefunden(true);
      // Am Handy liegt die Karte unter dem Blatt, darum steht das Ergebnis auch hier.
      const { meter, minuten: geht, hoehen } = runde.weg;
      setZustand(`${runde.name}: ${dauer(geht)}, ${kilometer(meter)}${hoehen ? `, ${Math.round(hoehen.auf)} m Aufstieg` : ""}`);
    } catch (e) {
      if (abbruch.signal.aborted) return;
      console.error("Rundweg", e);
      setZustand(e instanceof KeineRunde ? e.message : "Die Wegsuche antwortet gerade nicht. Versuch es später noch einmal.");
    }
  };

  return (
    <section className="passt" aria-labelledby="rundweg">
      <h2 id="rundweg">Runde ab Bahnhof</h2>
      <form
        className="fahrplan kurz"
        onSubmit={(e) => {
          e.preventDefault();
          suche();
        }}
      >
        <label>
          Start und Ziel
          <input
            type="text"
            required
            placeholder="Bahnhof"
            value={von}
            onChange={(e) => {
              setVon(e.target.value);
              setGefunden(false);
            }}
          />
        </label>
        <label>
          Gehzeit etwa
          <select
            value={minuten}
            onChange={(e) => {
              setMinuten(Number(e.target.value));
              setGefunden(false);
            }}
          >
            {DAUERN.map((m) => (
              <option key={m} value={m}>
                {dauer(m).replace(" 00 min", "")}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={!bereit || zustand === "sucht"}>
          {gefunden ? "Andere Runde" : "Runde suchen"}
        </button>
      </form>
      <p role="status">{zustand === "sucht" ? "Maply sucht Wege in alle Richtungen, das dauert ein paar Sekunden …" : zustand !== "ruht" && zustand}</p>
    </section>
  );
}
