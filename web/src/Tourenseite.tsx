import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Anreise } from "./Anreise";
import { type Sperrung, sperrungenAn } from "./bund";
import { along, performance_km } from "./core/core";
import type { Grundkarte } from "./ebenen";
import { APP } from "./geraet";
import { Hoehenprofil } from "./Hoehenprofil";
import { besteZeit, jetzt, SAISONS, schneefrei } from "./jahreszeit";
import { gebiete, landVon } from "./kantone";
import { LAENDER } from "./land";
import { type Liste, Merken } from "./Merken";
import { vorhabenWanderung } from "./merkliste";
import { ladeOrte, type Ort, SYMBOL } from "./orte";
import { distanz } from "./Ortskarte";
import { alsDatum, heute } from "./speicher";
import { type Aufnahme, speichereGpx, unterwegs } from "./touren";
import { Unterwegskarte } from "./Unterwegskarte";
import { dauer, kilometer, linieVon, nurKategorie, titel, uhrzeit, type Wanderung, wegart } from "./wanderungen";
import { Wetter } from "./Wetter";
import { Zurueck } from "./Zurueck";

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

type AmWeg = { ort: Ort; /** Meter ab Start */ ab: number; /** Meter neben dem Weg */ weit: number };

/** Orte höchstens `abstand` Meter neben dem Weg, in der Reihenfolge, in der man vorbeikommt */
function amWeg(w: Wanderung, orte: Ort[], abstand: number): AmWeg[] {
  const lonlat = new Float64Array(orte.length * 2);
  orte.forEach((o, i) => lonlat.set([o.lon, o.lat], i * 2));
  const treffer = along(Float64Array.from(linieVon(w).flat()), lonlat, abstand);
  return Array.from({ length: treffer.length / 3 }, (_, i) => ({
    ort: orte[treffer[3 * i]],
    ab: treffer[3 * i + 1],
    weit: treffer[3 * i + 2],
  }));
}

/** `wann` macht aus den Metern ab Start die Uhrzeit, zu der man dort war. */
function OrteAmWeg({ liste, wann, onOrt }: { liste: AmWeg[]; wann?: (ab: number) => string; onOrt: (o: Ort) => void }) {
  const [alle, setAlle] = useState(false);
  return (
    <>
      <ul className="liste">
        {(alle ? liste : liste.slice(0, 8)).map(({ ort: o, ab, weit }) => (
          <li key={o.id}>
            <button type="button" onClick={() => onOrt(o)}>
              <img src={SYMBOL[o.art]} alt="" width="26" height="26" />
              <span>
                {o.name ?? o.typ}
                <small>
                  {[o.name && o.typ, o.jahr, weit > 300 && `${distanz(weit)} neben dem Weg`].filter(Boolean).join(", ")}
                </small>
              </span>
              <span className="meter">{wann ? wann(ab) : `nach ${distanz(ab)}`}</span>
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

/** Zugeklappt, der Inhalt lädt erst beim Aufklappen. */
function Nachladen<T>({ titel, lade, children }: { titel: string; lade: () => Promise<T>; children: (inhalt: T) => ReactNode }) {
  const [inhalt, setInhalt] = useState<{ da: T } | "laedt" | "fehler">();
  const hole = () => {
    if (inhalt && inhalt !== "fehler") return;
    setInhalt("laedt");
    lade().then(
      (da) => setInhalt({ da }),
      (e) => {
        console.error(titel, e);
        setInhalt("fehler");
      },
    );
  };
  return (
    <details onToggle={(e) => e.currentTarget.open && hole()}>
      <summary>{titel}</summary>
      {inhalt === "laedt" && <p role="status">Wird geladen …</p>}
      {inhalt === "fehler" && (
        <p role="alert">
          Das liess sich nicht laden.{" "}
          <button type="button" className="textknopf" onClick={hole}>
            Noch einmal versuchen
          </button>
        </p>
      )}
      {typeof inhalt === "object" && children(inhalt.da)}
    </details>
  );
}

type AmWegProps = { w: Wanderung; wann?: (ab: number) => string; onOrt: (o: Ort) => void };

/** Wirtschaften und Brunnen sind grosse Dateien und kommen erst auf Wunsch. */
function Einkehren({ w, wann, onOrt }: AmWegProps) {
  const lade = async () => {
    const land = landVon(w.kantone[0]) ?? "ch";
    const [wirtschaft, wasser] = await Promise.all([ladeOrte(land, "wirtschaft"), ladeOrte(land, "wasser")]);
    return { wirtschaften: amWeg(w, wirtschaft.orte, 200), wasser: amWeg(w, wasser.orte, 60) };
  };
  return (
    <Nachladen titel="Einkehren und Trinkwasser am Weg" lade={lade}>
      {({ wirtschaften, wasser }) => {
        // Vom Start über alle Brunnen bis zum Ziel: das längste Stück ohne Wasser
        const stellen = [0, ...wasser.map((b) => b.ab), w.meter];
        const trocken = Math.max(...stellen.slice(1).map((m, i) => m - stellen[i]));
        return (
          <>
            <p>
              {wasser.length === 0
                ? "Keine bekannte Trinkwasserstelle direkt am Weg. Nimm genug mit."
                : `${wasser.length === 1 ? "1 Trinkwasserstelle" : `${wasser.length} Trinkwasserstellen`} direkt am Weg. Das längste Stück ohne misst ${distanz(trocken)}.`}
            </p>
            {wasser.length > 0 && (
              <p className="leise">
                Wasser nach {[...new Set(wasser.map((b) => distanz(b.ab)))].join(", ")}. Im Winter sind Brunnen oft
                abgestellt.
              </p>
            )}
            {wirtschaften.length ? (
              <OrteAmWeg liste={wirtschaften} wann={wann} onOrt={onOrt} />
            ) : (
              <p>Keine bekannte Wirtschaft am Weg. Pack Proviant ein.</p>
            )}
            <p className="leise">Ob offen ist, sagt dir die Wirtschaft. Im Winter und in der Zwischensaison ist oft zu.</p>
          </>
        );
      }}
    </Nachladen>
  );
}

/** Ein Schlachtfeld ist gross und sein Punkt auf der Karte ungenau. */
const SCHLACHT_M = 5000;

/** Zeigt auch, was auf der Karte ausgeschaltet ist, aber nur auf Wunsch. */
function Geschichte({ w, wann, onOrt }: AmWegProps) {
  const lade = async () => {
    const { orte } = await ladeOrte(landVon(w.kantone[0]) ?? "ch", "militaer");
    const schlachten = amWeg(w, orte.filter((o) => o.art === "schlacht"), SCHLACHT_M);
    return { schlachten, rest: amWeg(w, orte.filter((o) => o.art !== "schlacht"), 300) };
  };
  return (
    <Nachladen titel="Geschichte und Militär am Weg" lade={lade}>
      {({ schlachten, rest }) => (
        <>
          {schlachten.length > 0 && (
            <>
              <h4>Schlachten im Umkreis von 5 km</h4>
              <OrteAmWeg liste={schlachten} wann={(ab) => `nach ${distanz(ab)}`} onOrt={onOrt} />
            </>
          )}
          {rest.length > 0 && (
            <>
              <h4>Kriegsdenkmäler und Anlagen am Weg</h4>
              <OrteAmWeg liste={rest} wann={wann} onOrt={onOrt} />
            </>
          )}
          {schlachten.length + rest.length === 0 && (
            <p>Maply kennt hier keine Schlacht im Umkreis von 5 km und keine Anlage direkt am Weg.</p>
          )}
        </>
      )}
    </Nachladen>
  );
}

const tag = (ms: number) => alsDatum(new Date(ms).toLocaleDateString("sv"));

/** Wann, wie lange und wie schnell */
function Rueckblick({ w, a }: { w: Wanderung; a: Aufnahme }) {
  const ende = a.beginn + a.zeit.at(-1)! * 1000;
  const pausen = unterwegs(a) - Math.round(a.bewegt / 60);
  return (
    <>
      <p>
        <strong>
          {tag(a.beginn)}, {uhrzeit(a.beginn)} bis {tag(ende) !== tag(a.beginn) && `${tag(ende)}, `}
          {uhrzeit(ende)} Uhr
        </strong>
        <br />
        {dauer(Math.round(a.bewegt / 60))} in Bewegung{pausen > 0 && `, ${dauer(pausen)} Pause`}. Auf dem Wegweiser stünden{" "}
        {dauer(w.minuten)}.
      </p>
      {a.luecke > 0 && (
        <p className="warnung">
          Auf {distanz(a.luecke)} fehlte das GPS-Signal. Dort zeigt die Linie den direkten Weg, die Strecke war wohl länger.
        </p>
      )}
    </>
  );
}

type Props = {
  w: Wanderung;
  /** Nur bei Touren mit Zeiten */
  aufnahme?: Aufnahme;
  grundkarte: Grundkarte;
  onAufnehmen: () => void;
  alle: Wanderung[];
  /** Orte, die auf der Karte sichtbar sein dürfen */
  orte: Ort[];
  kernBereit: boolean;
  liste: Liste;
  /** Ergänzt «Zurück» */
  wohin?: string;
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
  const { w, aufnahme, alle, orte, kernBereit, liste } = p;
  const { wohin, onZurueck, onOrt, onWanderung, onRoute, onZeiger, onAendern, onLoeschen } = p;
  const land = landVon(w.kantone[0]) ?? "ch";
  // Diese Wanderungen stammen ganz aus OpenStreetMap, und für Österreich gibt es auch sonst nichts vom Bund.
  const ohneBund = land === "at" || w.id.startsWith("osm");
  const [sperrungen, setSperrungen] = useState<Sperrung[] | "fehler">();
  useEffect(() => {
    setSperrungen(undefined);
    if (aufnahme || land !== "ch") return () => onZeiger();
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
  const etappen = w.nr || w.etappe ? alle.filter((x) => x.nr === w.nr && x.route === w.route).sort((a, b) => (a.etappe ?? 0) - (b.etappe ?? 0)) : [];
  const nr = etappen.indexOf(w);
  const linie = linieVon(w);
  const [start, ende] = [linie[0], linie.at(-1)!].map(([lon, lat]) => ({ lon, lat }));
  const id = `tour:${w.id}`;
  const vorhaben = vorhabenWanderung(w, titel(w));
  const gemacht = liste.werte[id]?.erledigt;
  const wann =
    aufnahme &&
    ((ab: number) => {
      const i = Math.min(aufnahme.zeit.length - 1, Math.round((ab / w.meter) * (aufnahme.zeit.length - 1)));
      return `${uhrzeit(aufnahme.beginn + aufnahme.zeit[i] * 1000)} Uhr`;
    });
  const saison = jetzt();

  return (
    <article className="ortskarte" aria-labelledby="tour-name" tabIndex={-1}>
      <Zurueck wohin={wohin} onClick={onZurueck} />
      <div>
        <p className="leise">
          {w.route}
          {w.nr ? ` (Route ${w.nr})` : ""}
          {w.etappe ? `, Etappe ${w.etappe}` : ""}
        </p>
        <h2 id="tour-name">{titel(w)}</h2>
        {w.kantone.length > 0 && (
          <p>{gebiete(w.kantone)}</p>
        )}
      </div>
      <p className="wegweiser" aria-label={aufnahme ? `Unterwegs ${dauer(unterwegs(aufnahme))}` : `Gehzeit ${dauer(w.minuten)}`}>
        <span>{w.nach}</span>
        <strong>{dauer(aufnahme ? unterwegs(aufnahme) : w.minuten)}</strong>
      </p>
      {aufnahme && <Rueckblick w={w} a={aufnahme} />}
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
        {aufnahme && (
          <div>
            <dt title="In Bewegung, ohne Pausen">Tempo</dt>
            <dd>{((w.meter / Math.max(1, aufnahme.bewegt)) * 3.6).toFixed(1).replace(".", ",")} km/h</dd>
          </div>
        )}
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
      {land !== "ch" && !aufnahme && (
        <p className="leise">
          Gesperrte Wege kennt Maply in {LAENDER[land].name} nicht. Frag vor dem Start bei der Hütte oder im Tourismusbüro nach.
        </p>
      )}
      {Array.isArray(sperrungen) &&
        sperrungen.map((s) => (
          <p key={s.titel + s.dauer} role="alert" className="warnung">
            <strong>{s.titel}</strong>
            {s.dauer && `, ${s.dauer}`}
            {s.text && <span>{s.text}</span>}
          </p>
        ))}
      {!aufnahme && !schneefrei(w.hoch, saison) && (
        <p className="warnung">
          Im {SAISONS[saison]} liegt hier auf {w.hoch} m oft Schnee. Besser: {besteZeit(w.hoch)}.
        </p>
      )}

      <Hoehenprofil w={w} aufnahme={aufnahme} onZeiger={onZeiger} />

      <Schwierigkeit w={w} />
      {!aufnahme && (
        <>
          <p>
            <strong>Beste Zeit: {besteZeit(w.hoch)}</strong>
            <br />
            <span className="leise">Faustregel nach dem höchsten Punkt, kein Schneebericht</span>
          </p>
          <Merken id={id} vorhaben={vorhaben} liste={liste} />
        </>
      )}
      <button
        type="button"
        className="besuch"
        aria-pressed={Boolean(gemacht)}
        onClick={() =>
          liste.setze(id, {
            ...(liste.werte[id] ?? vorhaben),
            erledigt: gemacht ? undefined : aufnahme ? new Date(aufnahme.beginn).toLocaleDateString("sv") : heute(),
          })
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
        {!aufnahme && (
          <button type="button" onClick={p.onAufnehmen}>
            Diese Tour aufnehmen
          </button>
        )}
        <button type="button" disabled={!kernBereit} onClick={() => speichereGpx(w, aufnahme)}>
          Als GPX {APP ? "teilen" : "herunterladen"}
        </button>
        {onLoeschen && (
          <button type="button" onClick={onLoeschen}>
            Tour löschen
          </button>
        )}
      </div>

      {kernBereit && !aufnahme && <Wetter w={w} />}

      <section aria-labelledby="am-weg">
        <h3 id="am-weg">Das liegt am Weg</h3>
        {sehenswert.length ? (
          <OrteAmWeg key={w.id} liste={sehenswert} wann={wann} onOrt={onOrt} />
        ) : (
          <p>Zu deiner Auswahl an Orten liegt hier nichts Bekanntes direkt am Weg.</p>
        )}
        {kernBereit && <Geschichte key={`g${w.id}`} w={w} wann={wann} onOrt={onOrt} />}
        {kernBereit && <Einkehren key={w.id} w={w} wann={wann} onOrt={onOrt} />}
      </section>

      {!aufnahme && <Anreise ziel={start} ende={ende} gehzeit={w.minuten} />}
      {kernBereit && !aufnahme && "caches" in window && (APP || navigator.serviceWorker?.controller) && (
        <Unterwegskarte key={`${w.id}${p.grundkarte}`} w={w} karte={p.grundkarte} />
      )}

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
            Alle {etappen.length} Etappen{ohneBund && ", die Maply kennt"}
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
        {ohneBund
          ? `Höhen: Mapterhorn. ${w.schwer ? "Schwierigkeit: OpenStreetMap, sie kann veraltet sein. " : ""}`
          : "Höhen und Wegkategorie: swisstopo. "}
        {w.osm && "Genaue Stufe: OpenStreetMap, sie kann veraltet sein. "}
        Gehzeit ohne Pausen.
      </p>
    </article>
  );
}
