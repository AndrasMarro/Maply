import { useEffect, useState } from "react";
import { Anreise } from "./Anreise";
import { hoehepunkt, type Idee, type Reise, REISEN, seltenheit, type useAusflug, type useFusswege } from "./ausflug";
import { distances } from "./core/core";
import { type Saison, SAISONS } from "./jahreszeit";
import { kantonName } from "./kantone";
import { luftlinie } from "./kern";
import { type Liste, Merken } from "./Merken";
import { ladeOrte, type Ort, SYMBOL } from "./orte";
import { distanz } from "./Ortskarte";
import { SaisonWahl } from "./Tourenliste";
import { dauer, kilometer } from "./wanderungen";
import { useArtikel } from "./wikipedia";

const ohneBewegung = window.matchMedia("(prefers-reduced-motion: reduce)");

const schlichterName = (reise: Reise) => REISEN[reise].replaceAll("\u00ad", "");

type KartenProps = { reise: Reise; idee?: Idee; aktiv: boolean; gesperrt: boolean; onClick: () => void };

function Spielkarte({ reise, idee, aktiv, gesperrt, onClick }: KartenProps) {
  const ort = idee && hoehepunkt(idee);
  const artikel = useArtikel(ort?.wiki);
  const bild = artikel !== "fehler" && artikel?.bild?.quelle;
  const name = schlichterName(reise);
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
  saison: Saison;
  onSaison: (s: Saison) => void;
  wege: ReturnType<typeof useFusswege>;
  liste: Liste;
  ziehe: (reise: Reise) => Promise<Idee>;
  onZeige: (idee: Idee) => void;
  onOrt: (o: Ort) => void;
};

export function Ausflugsideen(p: Props) {
  const { ausflug, bereit, mitte, ziehe, onZeige, onOrt, saison, onSaison, wege, liste } = p;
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
      <SaisonWahl saison={saison} onSaison={onSaison} />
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
        {leer && "Dazu findet sich gerade nichts. Nimm ein anderes Gebiet, eine andere Jahreszeit oder mehr Arten."}
      </p>
      {aktiv && offen && (
        <Plan
          key={offen.flat().map((o) => o.id).join()}
          reise={aktiv}
          saison={saison}
          wege={wege}
          liste={liste}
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

/** Die drei nächsten Unterkünfte zum letzten Ort des ersten Tags */
function Uebernachten({ bei, onOrt }: { bei: Ort; onOrt: (o: Ort) => void }) {
  const [naechste, setNaechste] = useState<{ ort: Ort; meter: number }[] | "fehler">();
  useEffect(() => {
    let gilt = true;
    ladeOrte("unterkunft").then(
      ({ orte }) => {
        const punkte = new Float64Array(orte.length * 2);
        orte.forEach((o, i) => punkte.set([o.lon, o.lat], i * 2));
        const meter = distances(punkte, bei.lon, bei.lat);
        const nah = orte.map((ort, i) => ({ ort, meter: meter[i] })).sort((a, b) => a.meter - b.meter);
        if (gilt) setNaechste(nah.slice(0, 3));
      },
      (e) => {
        console.error("Unterkünfte", e);
        if (gilt) setNaechste("fehler");
      },
    );
    return () => {
      gilt = false;
    };
  }, [bei]);
  if (!Array.isArray(naechste)) return null;
  return (
    <div>
      <h3>Übernachten</h3>
      <ul className="liste">
        {naechste.map(({ ort, meter }) => (
          <li key={ort.id}>
            <button type="button" onClick={() => onOrt(ort)}>
              <img src={SYMBOL.unterkunft} alt="" width="26" height="26" />
              <span>
                {ort.name}
                <small>{ort.typ}</small>
              </span>
              <span className="meter">{distanz(meter)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type PlanProps = {
  reise: Reise;
  idee: Idee;
  saison: Saison;
  wege: ReturnType<typeof useFusswege>;
  liste: Liste;
  rundUm?: string;
  onOrt: (o: Ort) => void;
  onNeu: () => void;
  onZu: () => void;
};

function Plan({ reise, idee, saison, wege, liste, rundUm, onOrt, onNeu, onZu }: PlanProps) {
  const artikel = useArtikel(hoehepunkt(idee).wiki);
  const bild = artikel !== "fehler" && artikel?.bild;
  let nummer = 0;
  const alle = idee.flat();
  const kantone = [...new Set(alle.flatMap((o) => o.kanton ?? []))].map(kantonName);
  const letzterTag = idee.at(-1)!;
  const gehzeit = wege.reduce((s, w) => s + (typeof w === "object" ? w.minuten : 0), 0);
  return (
    <div className="plan">
      {kantone.length > 0 && (
        <p>
          {kantone.length === 1 ? "Kanton" : "Kantone"} {kantone.join(", ")}
        </p>
      )}
      {idee.map((tag, t) => {
        const schritte = tag.slice(1).map((o, i) => luftlinie(tag[i], o));
        const start = nummer;
        nummer += tag.length;
        const weg = wege[t];
        return (
          <div key={t}>
            <h3>
              {idee.length > 1 ? ["Samstag", "Sonntag"][t] : rundUm ? `Rund um ${rundUm}` : "Dein Tag"}
              {schritte.length > 0 && (
                <small>
                  {typeof weg === "object"
                    ? `${dauer(weg.minuten)} zu Fuss`
                    : `${distanz(schritte.reduce((a, b) => a + b, 0))} Luftlinie`}
                </small>
              )}
            </h3>
            {typeof weg === "object" && (
              <p className="leise">
                {kilometer(weg.meter)}
                {weg.auf === undefined ? ", ohne Aufstieg gerechnet" : `, ${weg.auf} m Aufstieg`}
              </p>
            )}
            {weg === "fehler" && <p className="leise">Der Fussweg lässt sich gerade nicht berechnen.</p>}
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
      {idee.length > 1 && <Uebernachten bei={idee[0].at(-1)!} onOrt={onOrt} />}
      <Merken
        id={`idee:${alle.map((o) => o.id).join()}`}
        vorhaben={{
          name: `${schlichterName(reise)}: ${hoehepunkt(idee).name}`,
          detail: `${alle.map((o) => o.name).join(", ")}, gezogen für ${SAISONS[saison]}`,
          saison,
          idee: { reise, tage: idee },
        }}
        liste={liste}
      />
      <Anreise
        ziel={idee[0][0]}
        ende={letzterTag.at(-1)}
        gehzeit={idee.length === 1 ? gehzeit || undefined : undefined}
        ohneRueckreise={idee.length > 1}
      />
      <p className="leise">
        Zufällige Idee. Den Fussweg berechnet OpenStreetMap, geprüft hat ihn niemand. Kläre Öffnungszeiten und Wetter ab.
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
