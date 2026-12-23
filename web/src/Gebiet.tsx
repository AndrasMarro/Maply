import { type Auswahl, UMKREISE } from "./auswahl";
import { KANTONE } from "./kantone";
import { HIER } from "./land";

type Props = {
  auswahl: Auswahl;
  meldung: string;
  onKanton: (kurz?: string) => void;
  onUmkreis: (km: number) => void;
  onStandort: () => void;
  onKartenmitte: () => void;
};

/** Wo gesucht wird: ein Kanton, ein Bundesland oder ein Umkreis, sonst das ganze Land */
export function Gebiet({ auswahl: { kanton, km, mitte }, meldung, onKanton, onUmkreis, onStandort, onKartenmitte }: Props) {
  return (
    <section aria-label="Gebiet" className="gebiet">
      <label>
        {HIER.region}
        <select value={kanton ?? ""} onChange={(e) => onKanton(e.target.value || undefined)}>
          <option value="">{HIER.ganz}</option>
          {Object.entries(KANTONE)
            .sort((a, b) => a[1].localeCompare(b[1], "de"))
            .map(([kurz, name]) => (
              <option key={kurz} value={kurz}>
                {name}
              </option>
            ))}
        </select>
      </label>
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
