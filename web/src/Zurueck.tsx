import { Zeichen } from "./Zeichen";

/** Bleibt beim Scrollen oben stehen. `wohin` ergänzt «Zurück». */
export const Zurueck = ({ wohin = "zur Übersicht", onClick }: { wohin?: string; onClick: () => void }) => (
  <div className="zurueckleiste">
    <button type="button" className="zurueck" onClick={onClick}>
      <Zeichen name="zurueck" gross={20} />
      Zurück {wohin}
    </button>
  </div>
);
