import type { CSSProperties } from "react";
import { AUFTRITTE } from "./auftritte";
import { Fenster } from "./Fenster";
import { ALLE, type KantonFlaeche, kantonName, umriss } from "./kantone";
import { HIER, LAND } from "./land";

export function Umriss({ flaeche }: { flaeche?: KantonFlaeche }) {
  if (!flaeche) return <svg viewBox="0 0 100 100" aria-hidden="true" />;
  const { d, breite, hoehe } = umriss(flaeche);
  return (
    <svg viewBox={`0 0 ${breite} ${hoehe}`} aria-hidden="true">
      <path d={d} fillRule="evenodd" />
    </svg>
  );
}

type Props = {
  flaechen: KantonFlaeche[];
  gewaehlt?: string;
  onWaehle: (kurz?: string) => void;
  onZu: () => void;
};

/** Alle Kantone oder Bundesländer nebeneinander, wie die Figuren in einem Spiel */
export function Kantonswahl({ flaechen, gewaehlt, onWaehle, onZu }: Props) {
  const kurze = Object.keys(ALLE[LAND]).sort((a, b) => kantonName(a).localeCompare(kantonName(b), "de"));
  return (
    <Fenster titel={`${HIER.region} wählen`} art="kantonswahl" onZu={onZu}>
      <button type="button" className="ganz" aria-pressed={!gewaehlt} onClick={() => onWaehle()}>
        {HIER.ganz}
      </button>
      <ul className="figuren">
        {kurze.map((k) => {
          const [grund, balken] = AUFTRITTE[k].farben;
          return (
            <li key={k}>
              <button
                type="button"
                aria-pressed={k === gewaehlt}
                style={{ "--grund": grund, "--balken": balken } as CSSProperties}
                onClick={() => onWaehle(k)}
              >
                <Umriss flaeche={flaechen.find((f) => f.properties.kurz === k)} />
                <strong>{kantonName(k)}</strong>
              </button>
            </li>
          );
        })}
      </ul>
    </Fenster>
  );
}
