import { useState } from "react";
import { APP } from "./geraet";
import { Lesefehler, liesGpx, type Tour, type Touren, unterwegs } from "./touren";
import { dauer, kilometer, titel } from "./wanderungen";

type Props = { touren: Touren; bereit: boolean; onTour: (t: Tour) => void };

/** Geplante, aufgenommene und eingelesene Touren */
export function MeineTouren({ touren, bereit, onTour }: Props) {
  const [liest, setLiest] = useState(false);
  const [fehler, setFehler] = useState("");
  const eigene = Object.values(touren.werte).sort((a, b) => b.stand - a.stand);
  const oeffne = async (datei: File) => {
    setLiest(true);
    setFehler("");
    try {
      const tour = await liesGpx(datei);
      touren.setze(tour.w.id, tour);
      onTour(tour);
    } catch (e) {
      console.error("GPX", e);
      setFehler(e instanceof Lesefehler ? e.message : "Das hat nicht geklappt. Versuch es noch einmal.");
    } finally {
      setLiest(false);
    }
  };
  return (
    <section aria-labelledby="touren">
      <h2 id="touren">Deine Touren</h2>
      {eigene.length === 0 && <p>Hier landen deine geplanten und aufgenommenen Touren und solche aus GPX-Dateien.</p>}
      <ul className="touren">
        {eigene.map((t) => (
          <li key={t.w.id}>
            <button type="button" onClick={() => onTour(t)}>
              <small>{t.w.route}</small>
              <strong>{titel(t.w)}</strong>
              <span>
                {dauer(t.aufnahme ? unterwegs(t.aufnahme) : t.w.minuten)}, {kilometer(t.w.meter)}, {t.w.auf} m Aufstieg
              </span>
            </button>
          </li>
        ))}
      </ul>
      {fehler && (
        <p role="alert" className="warnung">
          {fehler}
        </p>
      )}
      <label className="knopf datei">
        {liest ? "Datei wird gelesen …" : "GPX-Datei öffnen"}
        <input
          type="file"
          // Android kennt die Endung oft nicht und liesse die Dateien in der App nicht auswählen.
          accept={APP ? undefined : ".gpx,application/gpx+xml"}
          disabled={!bereit || liest}
          onChange={(e) => {
            const [datei] = e.target.files ?? [];
            // Sonst liesse sich dieselbe Datei kein zweites Mal wählen.
            e.target.value = "";
            if (datei) oeffne(datei);
          }}
        />
      </label>
      <p className="leise">Bei Aufnahmen von der Uhr siehst du auch Zeiten, Pausen und Tempo.</p>
    </section>
  );
}
