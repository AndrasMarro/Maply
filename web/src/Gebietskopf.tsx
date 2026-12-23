import { useState } from "react";
import { Fahne, Fahnen } from "./Fahnen";
import { kantonName } from "./kantone";
import { HIER } from "./land";
import { Zeichen } from "./Zeichen";

type Props = { kanton: string; onWahl: () => void; onAuftritt: () => void; onZu: () => void };

/** Ersetzt die Gebietsauswahl, solange ein Kanton oder Bundesland gewählt ist: eine Zeile statt vier. */
export function Gebietskopf({ kanton, onWahl, onAuftritt, onZu }: Props) {
  const [hymnen, setHymnen] = useState(false);
  return (
    <section className="gebietskopf" aria-label={HIER.region}>
      <div>
        <Fahne von={kanton} />
        <button type="button" className="wahl" aria-haspopup="dialog" aria-label={`${HIER.region}: ${kantonName(kanton)}, ändern`} onClick={onWahl}>
          <strong>{kantonName(kanton)}</strong>
          <Zeichen name="auf" gross={18} />
        </button>
        <button type="button" className="rund" title="Hymnen" aria-label="Hymnen" aria-expanded={hymnen} onClick={() => setHymnen(!hymnen)}>
          <Zeichen name="note" gross={20} />
        </button>
        <button type="button" className="rund" title="Auftritt" aria-label="Auftritt abspielen" onClick={onAuftritt}>
          <Zeichen name="hilfe" gross={20} />
        </button>
        <button type="button" className="rund" title={HIER.ganz} aria-label={`Zurück: ${HIER.ganz}`} onClick={onZu}>
          <Zeichen name="zu" gross={20} />
        </button>
      </div>
      {hymnen && <Fahnen kanton={kanton} />}
    </section>
  );
}
