import { type CSSProperties, useState } from "react";
import { AUFTRITTE } from "./auftritte";
import { type Auswahl, UMKREISE } from "./auswahl";
import { Fenster } from "./Fenster";
import { ALLE, type KantonFlaeche, kantonName, umriss } from "./kantone";
import { ALLE_LAENDER, HIER, LAENDER, LAND, type Land } from "./land";
import { Zeichen } from "./Zeichen";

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
  auswahl: Auswahl;
  /** Zum Beispiel, wenn der Standort nicht verfügbar ist */
  meldung: string;
  onLand: (land: Land) => void;
  onWaehle: (kurz?: string) => void;
  /** Umkreis um einen gesuchten Ort */
  onUmkreis: (km: number) => void;
  onStandort: (km: number) => void;
  onKartenmitte: (km: number) => void;
  onZu: () => void;
};

/** Wo man sich umschaut, alles in einem Fenster: Land, Umkreis, Kantone oder Bundesländer wie Figuren in einem Spiel */
export function Kantonswahl({ flaechen, auswahl: { kanton, km, mitte }, meldung, onLand, onWaehle, ...p }: Props) {
  const [weite, setWeite] = useState(km || 10);
  const kurze = Object.keys(ALLE[LAND]).sort((a, b) => kantonName(a).localeCompare(kantonName(b), "de"));
  const gesucht = mitte && !/^(die Kartenmitte|deinen Standort)$/.test(mitte.name) ? mitte.name : undefined;
  return (
    <Fenster titel="Wo willst du hin?" art="kantonswahl" onZu={p.onZu}>
      <div className="unterteilung" role="group" aria-label="Land">
        {ALLE_LAENDER.map((l) => (
          <button key={l} type="button" aria-pressed={l === LAND} onClick={() => onLand(l)}>
            {LAENDER[l].name}
          </button>
        ))}
      </div>
      <section className="umkreis" aria-label="In der Nähe">
        <div className="knoepfe">
          <button type="button" onClick={() => p.onStandort(weite)}>
            <Zeichen name="karte" gross={18} />
            In meiner Nähe
          </button>
          <button type="button" onClick={() => p.onKartenmitte(weite)}>
            Rund um die Kartenmitte
          </button>
          {gesucht && (
            <button type="button" onClick={() => p.onUmkreis(weite)}>
              Rund um {gesucht}
            </button>
          )}
        </div>
        <label className="zeile">
          <span>Umkreis</span>
          <select value={weite} onChange={(e) => setWeite(Number(e.target.value))}>
            {UMKREISE.map((k) => (
              <option key={k} value={k}>
                {k} km
              </option>
            ))}
          </select>
        </label>
        <p role="status" className="leise">
          {meldung}
        </p>
      </section>
      <button type="button" className="ganz" aria-pressed={!kanton && !km} onClick={() => onWaehle()}>
        {HIER.ganz}
      </button>
      <ul className="figuren">
        {kurze.map((k) => {
          const [grund, balken] = AUFTRITTE[k].farben;
          return (
            <li key={k}>
              <button
                type="button"
                aria-pressed={k === kanton}
                style={{ "--grund": grund, "--balken": balken } as CSSProperties}
                onClick={() => onWaehle(k)}
              >
                <Umriss flaeche={flaechen.find((f) => f.properties.kurz === k)} />
                {/* Weiches Trennzeichen, die langen Namen passen sonst nicht aufs Kärtchen */}
                <strong>{kantonName(k).replace("österreich", "\u00ADösterreich")}</strong>
              </button>
            </li>
          );
        })}
      </ul>
    </Fenster>
  );
}
