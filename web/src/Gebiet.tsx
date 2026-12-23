import { type Auswahl, UMKREISE } from "./auswahl";
import { kantonName } from "./kantone";
import { HIER } from "./land";
import { Zeichen } from "./Zeichen";

type Props = {
  auswahl: Auswahl;
  meldung: string;
  /** Öffnet die Auswahl der Kantone oder Bundesländer */
  onWahl: () => void;
  onUmkreis: (km: number) => void;
  onStandort: () => void;
  onKartenmitte: () => void;
};

/** Wo gesucht wird: ein Kanton, ein Bundesland oder ein Umkreis, sonst das ganze Land */
export function Gebiet({ auswahl: { kanton, km, mitte }, meldung, onWahl, onUmkreis, onStandort, onKartenmitte }: Props) {
  return (
    <section aria-label="Gebiet" className="gebiet">
      <div className="feld">
        {HIER.region}
        <button
          type="button"
          className="feldknopf"
          aria-haspopup="dialog"
          aria-label={`${HIER.region}: ${kanton ? kantonName(kanton) : HIER.ganz}`}
          onClick={onWahl}
        >
          <span>{kanton ? kantonName(kanton) : HIER.ganz}</span>
          <Zeichen name="auf" gross={18} />
        </button>
      </div>
      <label>
        Umkreis
        <select value={km} onChange={(e) => onUmkreis(Number(e.target.value))}>
          <option value={0}>Aus</option>
          {UMKREISE.map((k) => (
            <option key={k} value={k}>
              {k} km
            </option>
          ))}
        </select>
      </label>
      <div className="knoepfe">
        <button type="button" onClick={onStandort}>
          Mein Standort
        </button>
        <button type="button" onClick={onKartenmitte}>
          Kartenmitte
        </button>
      </div>
      <p role="status" className="leise">
        {meldung || (km && mitte ? `Rund um ${mitte.name}` : "")}
      </p>
    </section>
  );
}
