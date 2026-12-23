import { useState } from "react";
import { hoehepunkt, type Idee, type Reise, REISEN, seltenheit, type useAusflug } from "./ausflug";
import { type Ort, SYMBOL } from "./orte";
import { distanz } from "./Ortskarte";
import { luftlinie } from "./kern";
import { useArtikel } from "./wikipedia";

const ohneBewegung = window.matchMedia("(prefers-reduced-motion: reduce)");

type KartenProps = { reise: Reise; idee?: Idee; aktiv: boolean; gesperrt: boolean; onClick: () => void };

function Spielkarte({ reise, idee, aktiv, gesperrt, onClick }: KartenProps) {
  const ort = idee && hoehepunkt(idee);
  const artikel = useArtikel(ort?.wiki);
  const bild = artikel !== "fehler" && artikel?.bild?.quelle;
  const name = REISEN[reise].replaceAll("\u00ad", "");
  return (
    <li>
      <button
        type="button"
        className={ort ? "spielkarte offen" : "spielkarte"}
        aria-pressed={aktiv}
        aria-label={ort ? `${name}: ${ort.name}` : `${name} aufdecken`}
        disabled={gesperrt}
        onClick={onClick}
      >
        <span className="rueckseite" />
        <span className="vorderseite">
          {ort && (
            <>
              {bild ? <img key="foto" className="foto" src={bild} alt="" /> : <img src={SYMBOL[ort.art]} alt="" width="44" />}
              <span className="wert">{seltenheit(ort)}</span>
              <strong>{ort.name}</strong>
            </>
          )}
        </span>
      </button>
      <span aria-hidden="true">{REISEN[reise]}</span>
    </li>
  );
}

type Props = {
  ausflug: ReturnType<typeof useAusflug>;
  bereit: boolean;
  /** Woher «In der Nähe» gemessen wird */
  mitte?: string;
  ziehe: (reise: Reise) => Promise<Idee>;
  onZeige: (idee: Idee) => void;
  onOrt: (o: Ort) => void;
};

export function Ausflugsideen({ ausflug, bereit, mitte, ziehe, onZeige, onOrt }: Props) {
  const { idee, merke, aktiv, setAktiv } = ausflug;
  const [zieht, setZieht] = useState<Reise>();
  const [leer, setLeer] = useState(false);
  const offen = aktiv && idee(aktiv);

  const deckeAuf = async (reise: Reise) => {
    setAktiv(reise);
    setLeer(false);
    setZieht(reise);
    // Die alte Karte dreht sich zuerst um, dann kommt die neue.
    const umdrehen = new Promise((fertig) => setTimeout(fertig, idee(reise) && !ohneBewegung.matches ? 350 : 0));
    const [neu] = await Promise.all([ziehe(reise), umdrehen]);
    setZieht(undefined);
    if (!neu.length) {
      setLeer(true);
      return;
    }
    merke(reise, neu);
    onZeige(neu);
  };
  const waehle = (reise: Reise) => {
    if (zieht) return;
    const vorhanden = idee(reise);
    if (!vorhanden) return deckeAuf(reise);
    setAktiv(reise);
    setLeer(false);
    onZeige(vorhanden);
  };

  return (
    <section aria-labelledby="ideen">
      <h2 id="ideen">Ausflugsideen</h2>
      <ul className="spielkarten">
        {(Object.keys(REISEN) as Reise[]).map((reise) => (
          <Spielkarte
            key={reise}
            reise={reise}
            idee={zieht === reise ? undefined : idee(reise)}
            aktiv={aktiv === reise}
            gesperrt={!bereit}
            onClick={() => waehle(reise)}
          />
        ))}
      </ul>
      <p role="status">
        {!aktiv && "Tippe auf eine Karte. Jeden Tag liegen neue Ideen bereit."}
        {zieht === "nah" && !mitte && "Standort wird gesucht …"}
        {leer && "Dazu findet sich gerade nichts. Schalte unten mehr Arten ein."}
      </p>
      {aktiv && offen && (
        <Plan
          key={aktiv}
          idee={offen}
          rundUm={aktiv === "nah" ? mitte : undefined}
          onOrt={onOrt}
          onNeu={() => zieht || deckeAuf(aktiv)}
          onZu={() => setAktiv(undefined)}
        />
      )}
    </section>
  );
}

type PlanProps = { idee: Idee; rundUm?: string; onOrt: (o: Ort) => void; onNeu: () => void; onZu: () => void };

function Plan({ idee, rundUm, onOrt, onNeu, onZu }: PlanProps) {
  const artikel = useArtikel(hoehepunkt(idee).wiki);
  const bild = artikel !== "fehler" && artikel?.bild;
  let nummer = 0;
  return (
    <div className="plan">
      {idee.map((tag, t) => {
        const schritte = tag.slice(1).map((o, i) => luftlinie(tag[i], o));
        const start = nummer;
        nummer += tag.length;
        return (
          <div key={t}>
            <h3>
              {idee.length > 1 ? ["Samstag", "Sonntag"][t] : rundUm ? `Rund um ${rundUm}` : "Dein Tag"}
              {schritte.length > 0 && <small>{distanz(schritte.reduce((a, b) => a + b, 0))} Luftlinie</small>}
            </h3>
            <ol className="liste" start={start + 1}>
              {tag.map((o, i) => (
                <li key={o.id}>
                  <button type="button" onClick={() => onOrt(o)}>
                    <b className={t ? "nummer zweiter" : "nummer"}>{start + i + 1}</b>
                    <span>
                      {o.name}
                      <small>{[o.typ, i > 0 && `${distanz(schritte[i - 1])} weiter`].filter(Boolean).join(", ")}</small>
                    </span>
                    <img src={SYMBOL[o.art]} alt="" width="26" height="26" />
                  </button>
                </li>
              ))}
            </ol>
          </div>
        );
      })}
      <p className="leise">
        Zufällige Idee, kein geprüfter Weg. Kläre Route, Öffnungszeiten und Wetter ab
        {idee.length > 1 && ", die Übernachtung suchst du selbst"}.
        {bild && (
          <>
            {" "}
            <a href={bild.seite} target="_blank" rel="noopener">
              Kartenbild: Urheber und Lizenz
            </a>
          </>
        )}
      </p>
      <div className="knoepfe">
        <button type="button" onClick={onNeu}>
          Neue Idee
        </button>
        <button type="button" onClick={onZu}>
          Ausblenden
        </button>
      </div>
    </div>
  );
}
