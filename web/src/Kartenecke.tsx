import { useState } from "react";
import { AENDERUNGEN } from "./aenderungen";
import { Fenster } from "./Fenster";
import { APP, WEBSEITE } from "./geraet";
import { alsDatum } from "./speicher";
import { Zeichen } from "./Zeichen";

const GELESEN = "maply.gelesen";
const NEUSTES = AENDERUNGEN[0].titel;
/** Das Video ist mehrere MB gross. Die App hat es nicht dabei und holt es von der Webseite. */
const VIDEO = `${APP ? WEBSEITE : import.meta.env.BASE_URL}video/`;

/** Unten rechts auf der Karte: das Video zur Bedienung und was sich geändert hat */
export function Kartenecke() {
  const [offen, setOffen] = useState<"hilfe" | "neues">();
  const [neu, setNeu] = useState(() => {
    try {
      return localStorage.getItem(GELESEN) !== NEUSTES;
    } catch {
      return false;
    }
  });
  const zeigeNeues = () => {
    setOffen("neues");
    setNeu(false);
    try {
      localStorage.setItem(GELESEN, NEUSTES);
    } catch {
      // Ohne Speicher bleibt der Punkt beim nächsten Besuch.
    }
  };
  const zu = () => setOffen(undefined);
  return (
    <div className="kartenecke">
      <button type="button" className="kartenknopf" onClick={() => setOffen("hilfe")}>
        <Zeichen name="hilfe" gross={18} />
        <span>So geht’s</span>
      </button>
      <button type="button" className={neu ? "kartenknopf neu" : "kartenknopf"} onClick={zeigeNeues}>
        <Zeichen name="neu" gross={18} />
        <span>Neu</span>
      </button>
      {offen === "hilfe" && (
        <Fenster titel="So geht’s" art="hilfe" onZu={zu}>
          {/* Der ganze Text steht im Bild, einen Ton gibt es nicht. */}
          <video src={`${VIDEO}so-gehts.mp4`} poster={`${VIDEO}so-gehts.jpg`} controls playsInline preload="none" />
          <ol className="tipps-liste">
            <li>
              <strong>Entdecken:</strong> Oben wählst du Land, Kanton oder Umkreis. Oder decke eine Ausflugsidee auf.
            </li>
            <li>
              <strong>Ansehen:</strong> Ein Klick auf ein Bild zeigt alle Fotos und den ganzen Text.
            </li>
            <li>
              <strong>Wandern:</strong> Filtere nach Länge, Dauer und Schwierigkeit. Bei einer offenen Tour zeigt die Karte nur diesen Weg, bis du «Nur dieser Weg» ausschaltest.
            </li>
            <li>
              <strong>Planen:</strong> Tippe Punkte auf die Karte. Maply sucht den Weg und schaut nach dem Wetter.
            </li>
            <li>
              <strong>Aufnehmen:</strong> Oben links auf der Karte startest du die Aufnahme. Danach liegt die Tour unter «Gespeichert».
            </li>
          </ol>
        </Fenster>
      )}
      {offen === "neues" && (
        <Fenster titel="Was ist neu?" art="neues" onZu={zu}>
          <ol className="aenderungen">
            {AENDERUNGEN.map(({ titel, datum, punkte }, i) => (
              <li key={titel}>
                <h3>{titel}</h3>
                {datum !== AENDERUNGEN[i - 1]?.datum && <p className="leise">{alsDatum(datum)}</p>}
                {punkte.length === 1 ? (
                  <p>{punkte[0]}</p>
                ) : (
                  <ul>
                    {punkte.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </Fenster>
      )}
    </div>
  );
}
