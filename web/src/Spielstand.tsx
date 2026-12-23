import { ALLE, kantonName } from "./kantone";
import { ALLE_LAENDER, LAENDER } from "./land";
import { type Abzeichen, type Stand, stufe } from "./spielrechnung";
import { Zurueck } from "./Zurueck";

const MEDAILLE = ["noch keine Medaille", "Bronze", "Silber", "Gold"];
const zahl = (n: number) => n.toLocaleString("de-CH");
const orte = (n: number) => (n === 1 ? "1 Ort" : `${zahl(n)} Orte`);
export const kurzstand = (s: Stand) => `${zahl(s.aufgedeckt)} km², ${orte(s.gesammelt.size)}`;

function Medaille({ a }: { a: Abzeichen }) {
  const erreicht = stufe(a);
  const naechste = a.stufen[erreicht];
  const mass = (n: number) => [zahl(n), a.einheit].filter(Boolean).join(" ");
  return (
    <li>
      <svg viewBox="0 0 32 40" width="32" height="40" className={`medaille m${erreicht}`} role="img" aria-label={MEDAILLE[erreicht]}>
        <path d="M8 0h7l3 14h-6ZM24 0h-7l-3 14h6Z" />
        <circle cx="16" cy="26" r="12" />
        <text x="16" y="31" textAnchor="middle">{erreicht || ""}</text>
      </svg>
      <div>
        <strong>{a.name}</strong>
        <span>{naechste ? `${mass(a.wert)} von ${mass(naechste)}` : mass(a.wert)}</span>
        <progress value={naechste ? a.wert / naechste : 1} aria-label={`Fortschritt ${a.name}`} />
      </div>
    </li>
  );
}

type Props = {
  stand?: Stand;
  imSpiel: boolean;
  onSpiel: () => void;
  onKanton: (kurz: string) => void;
  onZurueck: () => void;
};

export function Spielstand({ stand, imSpiel, onSpiel, onKanton, onZurueck }: Props) {
  return (
    <article className="ortskarte" aria-labelledby="spielstand" tabIndex={-1}>
      <Zurueck wohin="" onClick={onZurueck} />
      <h2 id="spielstand">Spielstand</h2>
      {!stand ? (
        <p role="status">Wird berechnet …</p>
      ) : (
        <>
          <dl className="werte">
            <div>
              <dt title="Felder von einem Quadratkilometer">Aufgedeckt</dt>
              <dd>{zahl(stand.aufgedeckt)} km²</dd>
            </div>
            <div>
              <dt>Gesammelt</dt>
              <dd>{orte(stand.gesammelt.size)}</dd>
            </div>
            <div>
              <dt>Medaillen</dt>
              <dd>{stand.abzeichen.reduce((s, a) => s + stufe(a), 0)}</dd>
            </div>
          </dl>
          <p>
            Der Nebel lichtet sich, wo du warst: auf aufgenommenen Touren, abgehakten Wanderungen und bei Orten mit «Hier
            war ich». Was höchstens 150 m neben deinem Weg liegt, sammelst du automatisch.
          </p>
        </>
      )}
      <button type="button" className="knopf" onClick={onSpiel}>
        {imSpiel ? "Zurück zur normalen Karte" : "Spiel-Karte öffnen"}
      </button>
      {stand && (
        <>
          <h3>Medaillen</h3>
          <ul className="medaillen">
            {stand.abzeichen.map((a) => (
              <Medaille key={a.name} a={a} />
            ))}
          </ul>
          {ALLE_LAENDER.map((l) => {
            const alle = Object.keys(ALLE[l]);
            return (
              <div key={l}>
                <h3>
                  {alle.length > 1 ? `${LAENDER[l].regionen}: ${alle.filter((k) => stand.kantone.has(k)).length} von ${alle.length}` : LAENDER[l].name}
                </h3>
                <ul className="kantone">
                  {alle.map((k) => {
                    const n = stand.kantone.get(k);
                    return (
                      <li key={k}>
                        <button
                          type="button"
                          className={n === undefined ? undefined : "da"}
                          aria-label={`${kantonName(k)}: ${n === undefined ? "noch nicht besucht" : orte(n)}`}
                          title={kantonName(k)}
                          onClick={() => onKanton(k)}
                        >
                          {k}
                          <small>{n ?? "–"}</small>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </>
      )}
    </article>
  );
}
