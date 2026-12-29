import { useState } from "react";
import { Fahne, Fahnen } from "./Fahnen";
import { Zeichen } from "./Zeichen";

/** Fahne, Hymnen und Auftritt des gewählten Kantons oder Bundeslands. Sein Name steht oben in der Gebietswahl. */
export function Gebietskopf({ kanton, onAuftritt }: { kanton: string; onAuftritt: () => void }) {
  const [hymnen, setHymnen] = useState(false);
  return (
    <section className="gebietskopf">
      <div className="knoepfe">
        <Fahne von={kanton} />
        <button type="button" aria-expanded={hymnen} onClick={() => setHymnen(!hymnen)}>
          <Zeichen name="note" gross={18} />
          Hymnen
        </button>
        <button type="button" onClick={onAuftritt}>
          <Zeichen name="hilfe" gross={18} />
          Auftritt
        </button>
      </div>
      {hymnen && <Fahnen kanton={kanton} />}
    </section>
  );
}
