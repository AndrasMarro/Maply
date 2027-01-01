import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from "react";
import { Anreise } from "./Anreise";
import { type Sperrung, sperrungenAn } from "./bund";
import { performance_km } from "./core/core";
import { reiz } from "./ausflug";
import type { Grundkarte } from "./ebenen";
import { useBilder } from "./fotos";
import { APP } from "./geraet";
import { Hoehenprofil } from "./Hoehenprofil";
import { besteZeit, jetzt, SAISONS, schneefrei } from "./jahreszeit";
import { gebiete, landVon } from "./kantone";
import { LAENDER } from "./land";
import { type Liste, Merken } from "./Merken";
import { vorhabenWanderung } from "./merkliste";
import { ladeOrte, type Ort, SYMBOL } from "./orte";
import { Ortsbild } from "./Ortsbild";
import { distanz } from "./Ortskarte";
import { alsDatum, heute } from "./speicher";
import { type Aufnahme, linkZu, speichereGpx, type Tour, unterwegs } from "./touren";
import { Unterteilung } from "./Unterteilung";
import { Unterwegskarte } from "./Unterwegskarte";
import { type AmWeg, amWeg, dauer, FAHRT, kilometer, linieVon, nurKategorie, stufe, titel, uhrzeit, type Wanderung, wegart } from "./wanderungen";
import { Wetter } from "./Wetter";
import { Zeichen, type Zeichenname } from "./Zeichen";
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

const KACHELN = 8;

/** Sehenswertes mit Bild: zuerst die bekanntesten Orte, gezeigt in der Reihenfolge, in der man vorbeikommt */
function Sehenswertes({ liste, wann, onOrt }: { liste: AmWeg[]; wann?: (ab: number) => string; onOrt: (o: Ort) => void }) {
  const [zahl, setZahl] = useState(KACHELN);
  const gezeigt = [...liste].sort((a, b) => reiz(b.ort) - reiz(a.ort)).slice(0, zahl).sort((a, b) => a.ab - b.ab);
  const bilder = useBilder(gezeigt.map((a) => a.ort));
  return (
    <>
      <ul className="kacheln">
        {gezeigt.map(({ ort: o, ab, weit }) => (
          <li key={o.id}>
            <button type="button" onClick={() => onOrt(o)}>
              <span className="bild">
                <Ortsbild ort={o} quelle={bilder[o.id]} />
              </span>
              <strong>{o.name}</strong>
              <small>
                {wann ? wann(ab) : `nach ${distanz(ab)}`}, {o.typ}
                {weit > 100 && `, ${distanz(weit)} neben dem Weg`}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {liste.length > zahl && (
        <button type="button" className="knopf" onClick={() => setZahl(zahl + KACHELN)}>
          Mehr zeigen
        </button>
      )}
    </>
  );
}

/** Eine Kennzahl der Wanderung mit Zeichen */
const Zahl = ({ zeichen, name, titel, children }: { zeichen: Zeichenname; name: string; titel?: string; children: ReactNode }) => (
  <div title={titel}>
    <dt>
      <Zeichen name={zeichen} gross={18} />
      {name}
    </dt>
    <dd>{children}</dd>
  </div>
);

/** Farben der Wegweiser in der Schweiz und in Liechtenstein: gelb, weiss-rot-weiss, weiss-blau-weiss */
const MARKE = (schwer: number) => (schwer === 1 ? "#ffd100" : schwer <= 3 ? "#d8232a" : "#0a6fb4");

const TEILE = { ueberblick: "Überblick", amweg: "Am Weg", wetter: "Wetter", anreise: "Anreise" };
type Teil = keyof typeof TEILE;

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
  /** Nur bei eigenen Touren und solchen aus einem Link */
  eigene?: Tour;
  /** Nur bei Touren aus einem Link, die noch nicht gespeichert sind */
  onSpeichern?: () => void;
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
  /** Was die Karte neben dem Weg zeigen soll */
  onAmWeg: (orte?: Ort[]) => void;
  /** Nur bei geplanten Touren */
  onAendern?: () => void;
  /** Nur bei eigenen Touren */
  onLoeschen?: () => void;
};

/** Am Handy öffnet sich das Teilen-Menü, am PC liegt der Link in der Zwischenablage. */
function Teilen({ w, eigene }: { w: Wanderung; eigene?: Tour }) {
  const [link, setLink] = useState("");
  const [kopiert, setKopiert] = useState(false);
  // Safari erlaubt beides nur direkt nach dem Antippen, darum liegt der Link vorher bereit.
  useEffect(() => {
    setKopiert(false);
    linkZu(w, eigene).then(setLink, (e) => console.error("Teilen", e));
  }, [w, eigene]);
  const teile = async () => {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title: titel(w), url: link });
      await navigator.clipboard.writeText(link);
      setKopiert(true);
    } catch (e) {
      // Wer das Menü schliesst, wollte doch nicht teilen.
      if ((e as Error).name !== "AbortError") prompt("Diesen Link kannst du weitergeben:", link);
    }
  };
  return (
    <div className="merken">
      <button type="button" disabled={!link} onClick={teile}>
        <Zeichen name="teilen" />
        Teilen
      </button>
      <p role="status" className="leise">
        {kopiert && `Link kopiert.${eigene ? " Er enthält den ganzen Weg mit Start und Ziel, aber kein Datum und keine Zeiten." : ""}`}
      </p>
    </div>
  );
}

export function Tourenseite(p: Props) {
  const { w, aufnahme, alle, orte, kernBereit, liste } = p;
  const { wohin, onZurueck, onOrt, onWanderung, onRoute, onZeiger, onAendern, onLoeschen } = p;
  const land = landVon(w.kantone[0]) ?? "ch";
  // Diese Wanderungen stammen ganz aus OpenStreetMap, und für Österreich gibt es auch sonst nichts vom Bund.
  const ohneBund = land === "at" || w.id.startsWith("osm");
  const [sperrungen, setSperrungen] = useState<Sperrung[] | "fehler">();
  const [teil, setTeil] = useState<Teil>("ueberblick");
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
  // Die Karte zeigt, wovon die Seite gerade spricht.
  useEffect(() => {
    p.onAmWeg(teil === "amweg" ? sehenswert.map((a) => a.ort) : undefined);
    return () => p.onAmWeg();
  }, [teil, sehenswert]);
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
  const rund = w.von === w.nach;
  const { wetter, anreise, ...immer } = TEILE;
  const teile: Partial<typeof TEILE> = {
    ...immer,
    amweg: sehenswert.length ? `Am Weg (${sehenswert.length})` : TEILE.amweg,
    ...(!aufnahme && { wetter, anreise }),
  };

  return (
    <article className="ortskarte tour" aria-labelledby="tour-name" tabIndex={-1}>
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
      <dl className="kennzahlen">
        <Zahl zeichen="laenge" name="Länge">
          {kilometer(w.meter)}
        </Zahl>
        <Zahl zeichen="route" name="Aufstieg">
          {w.auf} m
        </Zahl>
        <Zahl zeichen="abstieg" name="Abstieg">
          {w.ab} m
        </Zahl>
        <Zahl zeichen="schild" name="Schwierigkeit">
          {w.schwer ? stufe(w) : "unbekannt"}
          {w.schwer && land !== "at" && <i style={{ "--marke": MARKE(w.schwer) } as CSSProperties} aria-hidden="true" />}
        </Zahl>
        {aufnahme ? (
          <Zahl zeichen="kraft" name="Tempo" titel="In Bewegung, ohne Pausen">
            {((w.meter / Math.max(1, aufnahme.bewegt)) * 3.6).toFixed(1).replace(".", ",")} km/h
          </Zahl>
        ) : (
          <Zahl zeichen="kalender" name="Beste Zeit" titel="Faustregel nach dem höchsten Punkt, kein Schneebericht">
            {besteZeit(w.hoch)}
          </Zahl>
        )}
        {kernBereit && (
          <Zahl zeichen="berg" name="Leistungs-km" titel="Länge in km, dazu 1 pro 100 m Aufstieg und 1 pro 150 m steilen Abstieg">
            {performance_km(Float64Array.from(w.profil), w.meter, w.auf).toFixed(1).replace(".", ",")}
          </Zahl>
        )}
      </dl>
      {p.onSpeichern && (
        <div className="geteilt">
          <p>Jemand hat diese Tour mit dir geteilt. Sie liegt noch nicht auf diesem Gerät.</p>
          <button type="button" className="knopf" onClick={p.onSpeichern}>
            <Zeichen name="gespeichert" gross={20} />
            Bei mir speichern
          </button>
        </div>
      )}
      <div className="aktionen">
        {!aufnahme && !p.onSpeichern && <Merken id={id} vorhaben={vorhaben} liste={liste} />}
        {!p.onSpeichern && (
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
            Gemacht
            {gemacht && <small>{alsDatum(gemacht)}</small>}
          </button>
        )}
        {!aufnahme && (
          <button type="button" onClick={p.onAufnehmen}>
            <Zeichen name="aufnahme" />
            Aufnehmen
          </button>
        )}
        <button type="button" disabled={!kernBereit} onClick={() => speichereGpx(w, aufnahme)}>
          <Zeichen name="datei" />
          GPX {APP ? "teilen" : "laden"}
        </button>
        {kernBereit && <Teilen w={w} eigene={p.eigene} />}
        {onAendern && (
          <button type="button" onClick={onAendern}>
            <Zeichen name="planen" />
            Ändern
          </button>
        )}
        {onLoeschen && (
          <button type="button" onClick={onLoeschen}>
            <Zeichen name="korb" />
            Löschen
          </button>
        )}
      </div>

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
      {!aufnahme && !schneefrei(w.hoch, saison) && (
        <p className="warnung">
          Im {SAISONS[saison]} liegt hier auf {w.hoch} m oft Schnee. Besser: {besteZeit(w.hoch)}.
        </p>
      )}

      <Unterteilung name="Zur Wanderung" teile={teile} gewaehlt={teil} onWaehle={setTeil} />

      {teil === "ueberblick" && (
        <>
          {aufnahme && <Rueckblick w={w} a={aufnahme} />}
          <Hoehenprofil w={w} aufnahme={aufnahme} onZeiger={onZeiger} />
          <ul className="enden">
            {(rund ? [["Start und Ziel", w.von, w.start] as const] : [["Start", w.von, w.start] as const, ["Ziel", w.nach, w.ziel] as const]).map(
              ([was, ort, halt]) => (
                <li key={was}>
                  <strong>
                    {/* GPX-Dateien nennen oft keine Orte. */}
                    {/^(Start|Ziel)$/.test(ort) ? was : `${was}: ${ort}`}
                  </strong>
                  <small>{halt ? `${FAHRT[halt.art]} ${halt.name}, ${distanz(halt.meter)} entfernt` : "Keine Haltestelle in der Nähe bekannt"}</small>
                </li>
              ),
            )}
          </ul>
          <Schwierigkeit w={w} />
          {land !== "ch" && !aufnahme && (
            <p className="leise">
              Gesperrte Wege kennt Maply in {LAENDER[land].name} nicht. Frag vor dem Start bei der Hütte oder im Tourismusbüro nach.
            </p>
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
        </>
      )}

      {teil === "amweg" && (
        <section aria-label="Das liegt am Weg">
          {sehenswert.length ? (
            <Sehenswertes key={w.id} liste={sehenswert} wann={wann} onOrt={onOrt} />
          ) : (
            <p>Zu deiner Auswahl an Orten liegt hier nichts Bekanntes direkt am Weg.</p>
          )}
          {kernBereit && <Geschichte key={`g${w.id}`} w={w} wann={wann} onOrt={onOrt} />}
          {kernBereit && <Einkehren key={w.id} w={w} wann={wann} onOrt={onOrt} />}
        </section>
      )}

      {/* Bleiben bestehen, damit Startzeit und Verbindungen beim Wechseln nicht verloren gehen. */}
      {!aufnahme && (
        <>
          <div hidden={teil !== "wetter"}>{kernBereit && <Wetter w={w} />}</div>
          <div className="ortskarte" hidden={teil !== "anreise"}>
            <Anreise ziel={start} ende={ende} gehzeit={w.minuten} />
            {kernBereit && "caches" in window && (APP || navigator.serviceWorker?.controller) && (
              <Unterwegskarte key={`${w.id}${p.grundkarte}`} w={w} karte={p.grundkarte} />
            )}
          </div>
        </>
      )}
    </article>
  );
}
