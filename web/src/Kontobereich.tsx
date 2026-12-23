import { useEffect, useRef, useState } from "react";
import { alleDaten } from "./abgleich";
import { APP, WEBSEITE } from "./geraet";
import { ANBIETER, type Anbieter, EINGERICHTET, type Konto, ladeAnbieter, ZURUECK } from "./konto";
import { heute, ladeHerunter } from "./speicher";
import { uhrzeit } from "./wanderungen";

/** Wer gerade von der Anmeldung zurückkommt, soll das Ergebnis sehen und nicht den Anfang der Merkliste. */
let zeigen = ZURUECK;

export function Kontobereich({ konto }: { konto: Konto }) {
  const abschnitt = useRef<HTMLElement>(null);
  useEffect(() => {
    if (zeigen) abschnitt.current?.scrollIntoView();
  }, [konto.person, konto.fremd, konto.meldung]);
  useEffect(() => () => void (zeigen = false), []);
  return (
    <section className="konto" aria-labelledby="konto" ref={abschnitt}>
      <h2 id="konto">{EINGERICHTET ? "Konto" : "Deine Daten"}</h2>
      {konto.meldung && (
        <p role="alert" className="warnung">
          {konto.meldung}
        </p>
      )}
      {!EINGERICHTET ? (
        <p>Touren, Merkliste und Besuche liegen nur auf diesem Gerät. Der Abgleich zwischen Geräten kommt mit dem Login.</p>
      ) : konto.angemeldet ? (
        <Angemeldet konto={konto} />
      ) : (
        <Anmelden konto={konto} />
      )}
      <div className="knoepfe">
        <button
          type="button"
          onClick={() => ladeHerunter(JSON.stringify(alleDaten(), null, 2), "application/json", `Maply ${heute()}.json`)}
        >
          Alle Daten herunterladen
        </button>
      </div>
      <p className="leise">
        <a href={`${APP ? WEBSEITE : import.meta.env.BASE_URL}datenschutz.html`}>Datenschutz</a>
      </p>
    </section>
  );
}

function Anmelden({ konto }: { konto: Konto }) {
  const [anbieter, setAnbieter] = useState<Anbieter[] | "fehler">();
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    const abbruch = new AbortController();
    setAnbieter(undefined);
    ladeAnbieter(AbortSignal.any([abbruch.signal, AbortSignal.timeout(10_000)])).then(setAnbieter, (e) => {
      if (abbruch.signal.aborted) return;
      console.error("Konto", e);
      setAnbieter("fehler");
    });
    return () => abbruch.abort();
  }, [versuch]);
  return (
    <>
      <p>
        Mit einem Konto hast du Touren, Merkliste und besuchte Orte auf allen deinen Geräten. Ohne Konto bleiben sie nur
        auf diesem.
      </p>
      {anbieter === undefined && <p role="status">Anmeldung wird geladen …</p>}
      {anbieter === "fehler" && (
        <p>
          Die Anmeldung ist gerade nicht erreichbar. Maply läuft ohne Konto normal weiter.{" "}
          <button type="button" className="textknopf" onClick={() => setVersuch(versuch + 1)}>
            Noch einmal versuchen
          </button>
        </p>
      )}
      {Array.isArray(anbieter) &&
        (anbieter.length ? (
          <div className="knoepfe">
            {anbieter.map((a) => (
              <button key={a} type="button" onClick={() => konto.anmelden(a)}>
                Mit {ANBIETER[a]} anmelden
              </button>
            ))}
          </div>
        ) : (
          <p>Zurzeit ist keine Anmeldung eingeschaltet.</p>
        ))}
    </>
  );
}

function Angemeldet({ konto }: { konto: Konto }) {
  const { person, fremd, lauf, zuletzt, abgelehnt } = konto;
  return (
    <>
      {person && (
        <p>
          Angemeldet als <strong>{person.email ?? person.user_metadata.name ?? "unbekannt"}</strong>
        </p>
      )}
      {fremd ? (
        <div role="alert" className="warnung">
          <p>
            Auf diesem Gerät liegen Einträge von einem anderen Konto. Entfernst du sie, gehen Änderungen verloren, die
            dort noch nicht angekommen sind.
          </p>
          <div className="knoepfe">
            <button type="button" onClick={() => konto.entscheide(true)}>
              In dieses Konto übernehmen
            </button>
            <button type="button" onClick={() => konto.entscheide(false)}>
              Vom Gerät entfernen
            </button>
          </div>
        </div>
      ) : (
        <p role={lauf === "wartet" ? "status" : undefined}>
          {lauf === "wartet"
            ? "Der Abgleich ist gerade nicht möglich und läuft später von selbst weiter. Deine Änderungen sind auf diesem Gerät gespeichert."
            : lauf === "ruht" && zuletzt
              ? `Abgeglichen um ${uhrzeit(zuletzt.getTime())}`
              : "Wird abgeglichen …"}
        </p>
      )}
      {abgelehnt > 0 && (
        <p role="alert" className="warnung">
          {abgelehnt === 1
            ? "Ein Eintrag liess sich nicht ins Konto übernehmen, zum Beispiel weil er zu gross ist. Er bleibt nur auf diesem Gerät."
            : `${abgelehnt} Einträge liessen sich nicht ins Konto übernehmen, zum Beispiel weil sie zu gross sind. Sie bleiben nur auf diesem Gerät.`}
        </p>
      )}
      <div className="knoepfe">
        <button type="button" onClick={konto.abmelden}>
          Abmelden
        </button>
        {person && (
          <button
            type="button"
            onClick={() =>
              confirm("Konto mit allen Einträgen darin endgültig löschen? Auf diesem Gerät bleibt alles, was jetzt hier liegt.") &&
              konto.loeschen()
            }
          >
            Konto löschen
          </button>
        )}
      </div>
      <p className="leise">Nach dem Abmelden bleiben die Einträge auf diesem Gerät.</p>
    </>
  );
}
