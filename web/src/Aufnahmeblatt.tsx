import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Aufzeichnung } from "./aufnahme";
import { APP } from "./geraet";
import { distanz } from "./Ortskarte";
import { useEbene } from "./stapel";
import { Lesefehler } from "./touren";
import { kilometer, titel, type Wanderung } from "./wanderungen";
import { Zurueck } from "./Zurueck";

const zwei = (n: number) => String(n).padStart(2, "0");
const uhr = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${zwei(Math.floor(s / 60) % 60)}:${zwei(s % 60)}`;
};

/** Sekunden zählen nur dort, wo man sie sieht. */
function useJetzt() {
  const [jetzt, setJetzt] = useState(Date.now);
  useEffect(() => {
    const takt = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(takt);
  }, []);
  return jetzt;
}

/** Liegt auf der Karte und zeigt, ob eine Aufnahme läuft. */
export function Aufnahmeknopf({ a, onClick }: { a: Aufzeichnung; onClick: () => void }) {
  return (
    <button type="button" className={a.laeuft ? "kartenknopf aufnahmeknopf laeuft" : "kartenknopf aufnahmeknopf"} onClick={onClick}>
      {!a.lauf ? "Aufnehmen" : a.laeuft ? <Laufzeit beginn={a.lauf.beginn} /> : "Aufnahme speichern"}
    </button>
  );
}

const Laufzeit = ({ beginn }: { beginn: number }) => <>Aufnahme {uhr(useJetzt() - beginn)}</>;

/** Was gerade nicht stimmt. Ohne Eintrag ist alles gut. */
function hinweise({ meldung, ungesichert, wach, live, lauf }: Aufzeichnung, jetzt: number) {
  const still = lauf ? jetzt - (live?.zuletzt ?? lauf.beginn) : 0;
  return [
    meldung,
    !meldung && still > 60_000 && `Seit ${Math.floor(still / 60_000)} min kein neues GPS-Signal.`,
    !wach && "Der Bildschirm lässt sich hier nicht wach halten. Stell in den Einstellungen des Handys die automatische Sperre aus.",
    ungesichert && "Dieser Browser speichert die Punkte nicht. Lass Maply offen, bis du die Tour gespeichert hast.",
  ].filter((h): h is string => Boolean(h));
}

type Props = {
  a: Aufzeichnung;
  /** Die Tour, der man folgt oder die gerade offen ist */
  tour?: Wanderung;
  bereit: boolean;
  onZurueck: () => void;
  onTasche: () => void;
  onSpeichere: (name: string) => Promise<void>;
};

export function Aufnahmeblatt({ a, tour, bereit, onZurueck, onTasche, onSpeichere }: Props) {
  const verwerfe = () => confirm("Diese Aufnahme löschen? Sie lässt sich nicht zurückholen.") && a.verwerfe();
  return (
    <article className="ortskarte" aria-labelledby="aufnahme" tabIndex={-1}>
      <Zurueck wohin="" onClick={onZurueck} />
      <h2 id="aufnahme">{!a.lauf ? "Tour aufnehmen" : a.laeuft ? "Aufnahme läuft" : "Aufnahme speichern"}</h2>
      {!a.lauf ? (
        <Bereit a={a} tour={tour} bereit={bereit} />
      ) : a.laeuft ? (
        <Laufend a={a} tour={tour} onTasche={onTasche} onVerwerfe={verwerfe} />
      ) : (
        <Fertig a={a} onSpeichere={onSpeichere} onVerwerfe={verwerfe} />
      )}
    </article>
  );
}

function Bereit({ a, tour, bereit }: Pick<Props, "a" | "tour" | "bereit">) {
  return (
    <>
      <p>Maply zeichnet deinen Weg auf. Danach siehst du Strecke, Steigung, Tempo und was am Weg lag.</p>
      {tour && (
        <p>
          Auf der Karte bleibt <strong>{titel(tour)}</strong> eingezeichnet.
        </p>
      )}
      {APP ? (
        <p>
          <strong>Du kannst den Bildschirm sperren.</strong> Die Aufnahme läuft weiter, bis du sie hier beendest. Eine
          Mitteilung zeigt dir, dass sie läuft.
        </p>
      ) : (
        <p className="warnung">
          <strong>Lass Maply offen und drück die Sperrtaste nicht.</strong> Sonst bekommt der Browser kein GPS. Für die
          Hosentasche gibt es nach dem Start den Taschenmodus.
        </p>
      )}
      {a.meldung && (
        <p role="alert" className="warnung">
          {a.meldung}
        </p>
      )}
      <button type="button" className="knopf" disabled={!bereit} onClick={() => a.starte(tour?.id)}>
        Aufnahme starten
      </button>
      <p className="leise">
        Pausen erkennt Maply selbst. Nimmst du mit der Uhr auf, öffne ihre GPX-Datei unter «Planen», dann bekommst du
        denselben Rückblick.
      </p>
    </>
  );
}

function Laufend({ a, tour, onTasche, onVerwerfe }: Pick<Props, "a" | "tour" | "onTasche"> & { onVerwerfe: () => void }) {
  const jetzt = useJetzt();
  const { live, lauf } = a;
  return (
    <>
      {tour && (
        <p>
          Du folgst <strong>{titel(tour)}</strong>.
        </p>
      )}
      <dl className="werte">
        <div>
          <dt>Unterwegs</dt>
          <dd>{uhr(jetzt - lauf!.beginn)}</dd>
        </div>
        <div>
          <dt>Strecke</dt>
          <dd>{live ? kilometer(live.meter) : "…"}</dd>
        </div>
        <div>
          <dt>In Bewegung</dt>
          <dd>{live ? uhr(live.bewegt * 1000) : "…"}</dd>
        </div>
      </dl>
      <p role="status" className="leise">
        {live ? `GPS auf ${Math.round(live.genau)} m genau` : "GPS wird gesucht …"}
      </p>
      {hinweise(a, jetzt).map((h) => (
        <p key={h} role="alert" className="warnung">
          {h}
        </p>
      ))}
      {live && live.luecke > 0 && (
        <p className="warnung">
          Auf {distanz(live.luecke)} fehlte das Signal. Dort zeigt die Linie den direkten Weg.
          {APP && " Passiert das oft, erlaube Maply in den Akku-Einstellungen des Handys die uneingeschränkte Nutzung."}
        </p>
      )}
      {!APP && (
        <button type="button" className="knopf" onClick={onTasche}>
          Taschenmodus
        </button>
      )}
      <div className="knoepfe">
        <button type="button" onClick={a.beende}>
          Aufnahme beenden
        </button>
        <button type="button" onClick={onVerwerfe}>
          Verwerfen
        </button>
      </div>
      <p className="leise">
        {APP
          ? "Du kannst den Bildschirm sperren oder andere Apps öffnen, die Aufnahme läuft weiter."
          : "Im Taschenmodus ist der Bildschirm schwarz und reagiert nicht auf Berührung, die Aufnahme läuft weiter."}
      </p>
    </>
  );
}

function Fertig({ a, onSpeichere, onVerwerfe }: Pick<Props, "a" | "onSpeichere"> & { onVerwerfe: () => void }) {
  const [name, setName] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState("");
  const { lauf, live, meldung } = a;
  const speichere = async (e: FormEvent) => {
    e.preventDefault();
    setLaeuft(true);
    setFehler("");
    try {
      await onSpeichere(name);
    } catch (e) {
      console.error("Aufnahme", e);
      setFehler(e instanceof Lesefehler ? e.message : "Das hat nicht geklappt. Versuch es noch einmal.");
      setLaeuft(false);
    }
  };
  return (
    <form className="speichern" onSubmit={speichere}>
      {meldung && <p className="warnung">{meldung}</p>}
      <p>
        {live ? kilometer(live.meter) : "Noch keine Strecke"} in {uhr(lauf!.ende! - lauf!.beginn)}
      </p>
      <label>
        Name (freiwillig)
        <input type="text" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button type="submit" className="knopf" disabled={laeuft || !live}>
        {laeuft ? "Wird ausgewertet …" : "Auswerten und speichern"}
      </button>
      {fehler && (
        <p role="alert" className="warnung">
          {fehler}
          <span>Die Aufnahme bleibt auf diesem Gerät, bis du sie speicherst oder löschst.</span>
        </p>
      )}
      <div className="knoepfe">
        <button type="button" disabled={laeuft} onClick={a.weiter}>
          Weiter aufnehmen
        </button>
        <button type="button" disabled={laeuft} onClick={onVerwerfe}>
          Verwerfen
        </button>
      </div>
    </form>
  );
}

const HALTEN = 1500;

/** Schwarzer Bildschirm für die Hosentasche. Nur langes Halten auf dem Knopf weckt ihn auf. */
export function Taschenmodus({ a, onZu }: { a: Aufzeichnung; onZu: () => void }) {
  const fenster = useRef<HTMLDialogElement>(null);
  const warten = useRef<number>(undefined);
  const [haelt, setHaelt] = useState(false);
  const jetzt = useJetzt();
  useEbene(true, onZu);
  useEffect(() => {
    fenster.current?.showModal();
    return () => {
      clearTimeout(warten.current);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  const druecke = (an: boolean) => {
    clearTimeout(warten.current);
    setHaelt(an);
    if (an) warten.current = window.setTimeout(onZu, HALTEN);
  };
  return (
    <dialog ref={fenster} className="tasche" aria-label="Taschenmodus" onClose={onZu} onContextMenu={(e) => e.preventDefault()}>
      <p>
        <strong>{uhr(jetzt - a.lauf!.beginn)}</strong>
        {a.live ? kilometer(a.live.meter) : "GPS wird gesucht …"}
      </p>
      {hinweise(a, jetzt).map((h) => (
        <p key={h}>{h}</p>
      ))}
      <button
        type="button"
        className={haelt ? "haelt" : undefined}
        onPointerDown={() => druecke(true)}
        onPointerUp={() => druecke(false)}
        onPointerLeave={() => druecke(false)}
        onPointerCancel={() => druecke(false)}
        // Tastatur und Screenreader lösen einen Klick ohne Zeiger aus.
        onClick={(e) => e.detail === 0 && onZu()}
      >
        Zum Aufwecken halten
      </button>
    </dialog>
  );
}
