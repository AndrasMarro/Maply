import { useEffect, useMemo, useState } from "react";
import { Anreise } from "./Anreise";
import { type Sperrung, sperrungenAn } from "./bund";
import { along, performance_km } from "./core/core";
import { Hoehenprofil } from "./Hoehenprofil";
import { besteZeit, jetzt, SAISONS, schneefrei } from "./jahreszeit";
import { kantonName } from "./kantone";
import { type Liste, Merken } from "./Merken";
import { vorhabenWanderung } from "./merkliste";
import { ladeOrte, type Ort, SYMBOL } from "./orte";
import { distanz } from "./Ortskarte";
import { alsDatum, heute } from "./speicher";
import { speichereGpx } from "./touren";
import { dauer, kilometer, linieVon, nurKategorie, titel, type Wanderung, wegart } from "./wanderungen";
import { Wetter } from "./Wetter";

const SAC = [
  "Wandern: gut gebahnter Weg, kaum Gefahren",
  "Bergwandern: teilweise steil, Trittsicherheit nötig",
  "Anspruchsvolles Bergwandern: ausgesetzte Stellen möglich",
  "Alpinwandern: ausgesetzt, manchmal braucht es die Hände",
  "Anspruchsvolles Alpinwandern: weglos, leichte Kletterstellen",
  "Schwieriges Alpinwandern: Kletterstellen, sehr ausgesetzt",
];

function Schwierigkeit({ w }: { w: Wanderung }) {
  if (!w.schwer) {
    return (
      <p>
        <strong>Schwierigkeit unbekannt</strong>
        <br />
        {w.markiert === undefined
          ? "Dazu fehlen Angaben. Erkundige dich vor dem Start."
          : "Der grösste Teil liegt nicht auf amtlichen Wanderwegen. Erkundige dich vor dem Start."}
      </p>
    );
  }
  const offen = nurKategorie(w);
  return (
    <p>
      <strong>{offen ? wegart(w.schwer) : `T${w.schwer} ${wegart(w.schwer)}`}</strong>
      <br />
      {offen
        ? w.schwer === 2
          ? "Teilweise steil und schmal, Trittsicherheit nötig. Ob T2 oder T3, ist nicht bekannt."
          : "Ausgesetzt, manchmal weglos. Nur mit Erfahrung im Gebirge."
        : SAC[w.schwer - 1]}
      {w.osm && w.osm > w.schwer && <> OpenStreetMap stuft Stellen als T{w.osm} ein.</>}
      {w.markiert !== undefined && w.markiert < 0.95 && (
        <> {Math.round(w.markiert * 100)} % der Strecke liegen auf amtlichen Wanderwegen.</>
      )}
    </p>
  );
}

type AmWeg = { ort: Ort; ab: number };

/** Orte höchstens `abstand` Meter neben dem Weg, in der Reihenfolge, in der man vorbeikommt */
function amWeg(w: Wanderung, orte: Ort[], abstand: number): AmWeg[] {
  const lonlat = new Float64Array(orte.length * 2);
  orte.forEach((o, i) => lonlat.set([o.lon, o.lat], i * 2));
  const treffer = along(Float64Array.from(linieVon(w).flat()), lonlat, abstand);
  return Array.from({ length: treffer.length / 3 }, (_, i) => ({ ort: orte[treffer[3 * i]], ab: treffer[3 * i + 1] }));
}

function OrteAmWeg({ liste, onOrt }: { liste: AmWeg[]; onOrt: (o: Ort) => void }) {
  const [alle, setAlle] = useState(false);
  return (
    <>
      <ul className="liste">
        {(alle ? liste : liste.slice(0, 8)).map(({ ort: o, ab }) => (
          <li key={o.id}>
            <button type="button" onClick={() => onOrt(o)}>
              <img src={SYMBOL[o.art]} alt="" width="26" height="26" />
              <span>
                {o.name ?? o.typ}
                {o.name && <small>{o.typ}</small>}
              </span>
              <span className="meter">nach {distanz(ab)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!alle && liste.length > 8 && (
        <button type="button" className="textknopf" onClick={() => setAlle(true)}>
          Alle {liste.length} zeigen
        </button>
      )}
    </>
  );
}

/** Wirtschaften und Brunnen sind grosse Dateien und kommen erst auf Wunsch. */
function Einkehren({ w, onOrt }: { w: Wanderung; onOrt: (o: Ort) => void }) {
  const [liste, setListe] = useState<{ wirtschaften: AmWeg[]; wasser: AmWeg[] } | "laedt" | "fehler">();
  const lade = () => {
    if (liste && liste !== "fehler") return;
    setListe("laedt");
    Promise.all([ladeOrte("wirtschaft"), ladeOrte("wasser")]).then(
      ([wirtschaft, wasser]) =>
        setListe({ wirtschaften: amWeg(w, wirtschaft.orte, 200), wasser: amWeg(w, wasser.orte, 60) }),
      (e) => {
        console.error("Einkehren", e);
        setListe("fehler");
      },
    );
  };
  // Vom Start über alle Brunnen bis zum Ziel: das längste Stück ohne Wasser
  const stellen = typeof liste === "object" ? [0, ...liste.wasser.map((b) => b.ab), w.meter] : [];
  const trocken = Math.max(...stellen.slice(1).map((m, i) => m - stellen[i]));
  return (
    <details onToggle={(e) => e.currentTarget.open && lade()}>
      <summary>Einkehren und Trinkwasser am Weg</summary>
      {liste === "laedt" && <p role="status">Wird geladen …</p>}
      {liste === "fehler" && (
        <p role="alert">
          Das liess sich nicht laden.{" "}
          <button type="button" className="textknopf" onClick={lade}>
            Noch einmal versuchen
          </button>
        </p>
      )}
      {typeof liste === "object" && (
        <>
          <p>
            {liste.wasser.length === 0
              ? "Keine bekannte Trinkwasserstelle direkt am Weg. Nimm genug mit."
              : `${liste.wasser.length === 1 ? "1 Trinkwasserstelle" : `${liste.wasser.length} Trinkwasserstellen`} direkt am Weg. Das längste Stück ohne misst ${distanz(trocken)}.`}
          </p>
          {liste.wasser.length > 0 && (
            <p className="leise">Wasser nach {[...new Set(liste.wasser.map((b) => distanz(b.ab)))].join(", ")}. Im Winter sind Brunnen oft abgestellt.</p>
          )}
          {liste.wirtschaften.length ? (
            <OrteAmWeg liste={liste.wirtschaften} onOrt={onOrt} />
          ) : (
            <p>Keine bekannte Wirtschaft am Weg. Pack Proviant ein.</p>
          )}
          <p className="leise">Ob offen ist, sagt dir die Wirtschaft. Im Winter und in der Zwischensaison ist oft zu.</p>
        </>
      )}
    </details>
  );
}

type Props = {
  w: Wanderung;
  alle: Wanderung[];
  /** Orte, die auf der Karte sichtbar sein dürfen */
  orte: Ort[];
  kernBereit: boolean;
  liste: Liste;
  onZurueck: () => void;
  onOrt: (o: Ort) => void;
  onWanderung: (w: Wanderung) => void;
  onRoute: (route: string) => void;
  onZeiger: (anteil?: number) => void;
  /** Nur bei geplanten Touren */
  onAendern?: () => void;
  /** Nur bei eigenen Touren */
  onLoeschen?: () => void;
};

export function Tourenseite(p: Props) {
  const { w, alle, orte, kernBereit, liste, onZurueck, onOrt, onWanderung, onRoute, onZeiger, onAendern, onLoeschen } = p;
  const [sperrungen, setSperrungen] = useState<Sperrung[] | "fehler">();
  useEffect(() => {
    setSperrungen(undefined);
    const abbruch = new AbortController();
    sperrungenAn(linieVon(w), AbortSignal.any([abbruch.signal, AbortSignal.timeout(12_000)])).then(setSperrungen, (e) => {
      if (abbruch.signal.aborted) return;
      console.error("Sperrungen", e);
      setSperrungen("fehler");
    });
    return () => {
      abbruch.abort();
      onZeiger();
    };
  }, [w]);

  const sehenswert = useMemo(
    () => (kernBereit ? amWeg(w, orte.filter((o) => o.name && o.art !== "wasser" && o.art !== "wirtschaft" && o.art !== "unterkunft"), 300) : []),
    [w, orte, kernBereit],
  );
  const etappen = w.nr ? alle.filter((x) => x.nr === w.nr && x.route === w.route).sort((a, b) => (a.etappe ?? 0) - (b.etappe ?? 0)) : [];
  const nr = etappen.indexOf(w);
  const linie = linieVon(w);
  const [start, ende] = [linie[0], linie.at(-1)!].map(([lon, lat]) => ({ lon, lat }));
  const id = `tour:${w.id}`;
  const vorhaben = vorhabenWanderung(w, titel(w));
  const gemacht = liste.werte[id]?.erledigt;
  const saison = jetzt();

  return (
    <article className="ortskarte" aria-labelledby="tour-name" tabIndex={-1}>
      <button type="button" className="textknopf" onClick={onZurueck}>
        ‹ Zurück
      </button>
      <div>
        <p className="leise">
          {w.route}
          {w.nr ? ` (Route ${w.nr})` : ""}
          {w.etappe ? `, Etappe ${w.etappe}` : ""}
        </p>
        <h2 id="tour-name">{titel(w)}</h2>
        {w.kantone.length > 0 && (
          <p>
            {w.kantone.length === 1 ? "Kanton" : "Kantone"} {w.kantone.map(kantonName).join(", ")}
          </p>
        )}
      </div>
      <p className="wegweiser" aria-label={`Gehzeit ${dauer(w.minuten)}`}>
        <span>{w.nach}</span>
        <strong>{dauer(w.minuten)}</strong>
      </p>
      <dl className="werte">
        <div>
          <dt>Länge</dt>
          <dd>{kilometer(w.meter)}</dd>
        </div>
        <div>
          <dt>Aufstieg</dt>
          <dd>{w.auf} m</dd>
        </div>
        <div>
          <dt>Abstieg</dt>
          <dd>{w.ab} m</dd>
        </div>
        {kernBereit && (
          <div>
            <dt title="Länge in km, dazu 1 pro 100 m Aufstieg und 1 pro 150 m steilen Abstieg">Leistungs-km</dt>
            <dd>{performance_km(Float64Array.from(w.profil), w.meter, w.auf).toFixed(1).replace(".", ",")}</dd>
          </div>
        )}
      </dl>

      {sperrungen === "fehler" && (
        <p className="warnung">Ob der Weg gesperrt ist, lässt sich gerade nicht abfragen. Prüf es vor dem Start.</p>
      )}
      {Array.isArray(sperrungen) &&
        sperrungen.map((s) => (
          <p key={s.titel + s.dauer} role="alert" className="warnung">
            <strong>{s.titel}</strong>
            {s.dauer && `, ${s.dauer}`}
            {s.text && <span>{s.text}</span>}
          </p>
        ))}
      {!schneefrei(w.hoch, saison) && (
        <p className="warnung">
          Im {SAISONS[saison]} liegt hier auf {w.hoch} m oft Schnee. Besser: {besteZeit(w.hoch)}.
        </p>
      )}

      <Hoehenprofil w={w} onZeiger={onZeiger} />

      <Schwierigkeit w={w} />
      <p>
        <strong>Beste Zeit: {besteZeit(w.hoch)}</strong>
        <br />
        <span className="leise">Faustregel nach dem höchsten Punkt, kein Schneebericht</span>
      </p>

      <Merken id={id} vorhaben={vorhaben} liste={liste} />
      <button
        type="button"
        className="besuch"
        aria-pressed={Boolean(gemacht)}
        onClick={() =>
          liste.setze(id, { ...(liste.werte[id] ?? vorhaben), erledigt: gemacht ? undefined : heute() })
        }
      >
        Habe ich gemacht
        {gemacht && <small>{alsDatum(gemacht)}</small>}
      </button>
      <div className="knoepfe">
        {onAendern && (
          <button type="button" onClick={onAendern}>
            Route ändern
          </button>
        )}
        <button type="button" disabled={!kernBereit} onClick={() => speichereGpx(w)}>
          Als GPX herunterladen
        </button>
        {onLoeschen && (
          <button type="button" onClick={onLoeschen}>
            Tour löschen
          </button>
        )}
      </div>

      {kernBereit && <Wetter w={w} />}

      <section aria-labelledby="am-weg">
        <h3 id="am-weg">Das liegt am Weg</h3>
        {sehenswert.length ? (
          <OrteAmWeg key={w.id} liste={sehenswert} onOrt={onOrt} />
        ) : (
          <p>Zu deiner Auswahl an Orten liegt hier nichts Bekanntes direkt am Weg.</p>
        )}
        {kernBereit && <Einkehren key={w.id} w={w} onOrt={onOrt} />}
      </section>

      <Anreise ziel={start} ende={ende} gehzeit={w.minuten} />

      {etappen.length > 1 && (
        <section aria-labelledby="etappen">
          <h3 id="etappen">{w.route}</h3>
          <div className="knoepfe">
            <button type="button" disabled={nr === 0} onClick={() => onWanderung(etappen[nr - 1])}>
              ‹ Etappe davor
            </button>
            <button type="button" disabled={nr === etappen.length - 1} onClick={() => onWanderung(etappen[nr + 1])}>
              Etappe danach ›
            </button>
          </div>
          <button type="button" className="textknopf" onClick={() => onRoute(w.route)}>
            Alle {etappen.length} Etappen
          </button>
        </section>
      )}
      <p className="leise">
        {(w.web || w.nr) && (
          <>
            <a href={w.web ?? `https://schweizmobil.ch/de/wanderland/route-${w.nr}`} target="_blank" rel="noopener">
              {w.web ? "Mehr zu dieser Strecke" : "Diese Route bei SchweizMobil"}
            </a>
            <br />
          </>
        )}
        {w.nr
          ? "Weg: Wanderland Schweiz (ASTRA)."
          : w.markiert !== undefined || w.name
            ? `${w.route}.`
            : "Weg: OpenStreetMap."}{" "}
        Höhen und Wegkategorie: swisstopo. {w.osm && "Genaue Stufe: OpenStreetMap, sie kann veraltet sein. "}
        Gehzeit ohne Pausen.
      </p>
    </article>
  );
}
