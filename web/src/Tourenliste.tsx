import { useEffect, useState } from "react";
import { ALLE_SAISONS, jetzt, type Saison, SAISONS } from "./jahreszeit";
import { distanz } from "./Ortskarte";
import { Zeichen } from "./Zeichen";
import { dauer, FAHRT, type Filter, type Fund, kilometer, OHNE_FILTER, stufe, titel, type Wanderung } from "./wanderungen";

const PRO_SEITE = 20;

export function SaisonWahl({ saison, onSaison }: { saison: Saison; onSaison: (s: Saison) => void }) {
  return (
    <label className="zeile">
      <span>Jahreszeit</span>
      <select value={saison} onChange={(e) => onSaison(e.target.value as Saison)}>
        {ALLE_SAISONS.map((s) => (
          <option key={s} value={s}>
            {SAISONS[s]}
            {s === jetzt() ? " (jetzt)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

type Zahl = "minuten" | "meter" | "auf" | "schwer";
const STUFEN: Record<Zahl, { name: string; werte: [number, string][] }> = {
  minuten: { name: "Gehzeit", werte: [[120, "bis 2 h"], [180, "bis 3 h"], [270, "bis 4½ h"], [360, "bis 6 h"]] },
  meter: { name: "Länge", werte: [[6000, "bis 6 km"], [10_000, "bis 10 km"], [15_000, "bis 15 km"], [20_000, "bis 20 km"]] },
  auf: { name: "Aufstieg", werte: [[200, "bis 200 m"], [500, "bis 500 m"], [1000, "bis 1000 m"]] },
  schwer: { name: "Schwierigkeit", werte: [[1, "nur leicht (T1)"], [2, "bis T2"], [3, "bis T3"]] },
};

/** `weit` sagt, was die Meter bedeuten. */
export function Tourenzeilen({ funde, weit, onOeffne }: { funde: Fund[]; weit: string; onOeffne: (w: Wanderung) => void }) {
  return (
    <ul className="touren">
      {funde.map(({ w, meter }) => (
        <li key={w.id}>
          <button type="button" onClick={() => onOeffne(w)}>
            <small>
              {w.route}
              {w.etappe ? `, Etappe ${w.etappe}` : ""}
            </small>
            <strong>{titel(w)}</strong>
            <span>
              {dauer(w.minuten)}, {kilometer(w.meter)}, {w.auf} m Aufstieg{w.schwer ? `, ${stufe(w)}` : ""}
            </span>
            <small>
              {[
                w.kantone.length && w.kantone.join(", "),
                w.start ? `${FAHRT[w.start.art]} am Start` : "ohne Haltestelle am Start",
                meter !== undefined && `${distanz(meter)} ${weit}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </button>
        </li>
      ))}
    </ul>
  );
}

type Props = {
  funde: Fund[];
  filter: Filter;
  onFilter: (f: Filter) => void;
  saison: Saison;
  onSaison: (s: Saison) => void;
  onOeffne: (w: Wanderung) => void;
  onZeige: () => void;
};

export function Tourenliste({ funde, filter, onFilter, saison, onSaison, onOeffne, onZeige }: Props) {
  const [anzahl, setAnzahl] = useState(PRO_SEITE);
  useEffect(() => setAnzahl(PRO_SEITE), [funde]);
  const aktiv = [
    filter.saison && `passt zu ${SAISONS[saison]}`,
    ...(Object.keys(STUFEN) as Zahl[]).map((z) => STUFEN[z].werte.find(([wert]) => wert === filter[z])?.[1]),
    filter.bahn && "mit dem Zug",
  ].filter(Boolean);
  return (
    <section aria-labelledby="wanderungen">
      {filter.route ? (
        <>
          <h2 id="wanderungen">{filter.route}</h2>
          <button type="button" className="textknopf" onClick={() => onFilter({ ...filter, route: undefined })}>
            Wieder alle Wanderungen zeigen
          </button>
        </>
      ) : (
        <>
          <h2 id="wanderungen">{funde.length === 1 ? "1 Wanderung" : `${funde.length} Wanderungen`}</h2>
          <details className="filter">
            <summary>
              Filter
              <small>{aktiv.join(", ") || "alle Wanderungen"}</small>
              <Zeichen name="auf" gross={18} />
            </summary>
            <div>
              <SaisonWahl saison={saison} onSaison={onSaison} />
              <label className="haken">
                <input
                  type="checkbox"
                  checked={filter.saison}
                  onChange={(e) => onFilter({ ...filter, saison: e.target.checked })}
                />
                Nur was zur Jahreszeit passt
              </label>
              <div className="stufen">
                {(Object.keys(STUFEN) as Zahl[]).map((z) => (
                  <label key={z}>
                    {STUFEN[z].name}
                    <select value={filter[z]} onChange={(e) => onFilter({ ...filter, [z]: Number(e.target.value) })}>
                      <option value={0}>Egal</option>
                      {STUFEN[z].werte.map(([wert, name]) => (
                        <option key={wert} value={wert}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <label className="haken">
                <input type="checkbox" checked={filter.bahn} onChange={(e) => onFilter({ ...filter, bahn: e.target.checked })} />
                Start und Ziel mit dem Zug erreichbar
              </label>
            </div>
          </details>
        </>
      )}
      {funde.length === 0 ? (
        <p>
          Dazu passt keine Wanderung.{" "}
          <button type="button" className="textknopf" onClick={() => onFilter({ ...OHNE_FILTER, saison: false })}>
            Filter zurücksetzen
          </button>
        </p>
      ) : (
        <button type="button" className="textknopf" onClick={onZeige}>
          Alle auf der Karte zeigen
        </button>
      )}
      <Tourenzeilen funde={funde.slice(0, anzahl)} weit="entfernt" onOeffne={onOeffne} />
      {funde.length > anzahl && (
        <button type="button" className="knopf" onClick={() => setAnzahl(anzahl + PRO_SEITE)}>
          Weitere Wanderungen zeigen
        </button>
      )}
    </section>
  );
}
