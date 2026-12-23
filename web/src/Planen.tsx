import { useMemo, useState } from "react";
import { along } from "./core/core";
import { APP } from "./geraet";
import { Hoehenprofil } from "./Hoehenprofil";
import { distanz } from "./Ortskarte";
import { HOECHSTENS, type Planung } from "./planung";
import { vergissKarte } from "./kartenspeicher";
import { baueTour, Lesefehler, liesGpx, type Tour, type Touren, unterwegs } from "./touren";
import { dauer, kilometer, titel } from "./wanderungen";

type Props = {
  planung: Planung;
  touren: Touren;
  bereit: boolean;
  onTour: (t: Tour) => void;
  onZeiger: (anteil?: number) => void;
};

export function Planen({ planung: p, touren, bereit, onTour, onZeiger }: Props) {
  const { weg, zustand, punkte } = p;
  const [laeuft, setLaeuft] = useState<"speichert" | "liest">();
  const [fehler, setFehler] = useState("");
  const alt = p.id ? touren.werte[p.id] : undefined;
  const eigene = Object.values(touren.werte).sort((a, b) => b.stand - a.stand);

  // Wie weit jeder Punkt vom nächsten Weg weg liegt, sonst wundert man sich über Umwege.
  const daneben = useMemo(() => {
    const abstand = new Map<number, number>();
    if (!weg) return abstand;
    const treffer = along(
      Float64Array.from(weg.linie.flat()),
      Float64Array.from(punkte.flatMap((q) => [q.lon, q.lat])),
      Number.POSITIVE_INFINITY,
    );
    for (let i = 0; i < treffer.length; i += 3) abstand.set(treffer[i], treffer[i + 2]);
    return abstand;
  }, [weg, punkte]);

  const erledige = async (was: "speichert" | "liest", arbeit: () => Promise<Tour>) => {
    setLaeuft(was);
    setFehler("");
    try {
      const tour = await arbeit();
      touren.setze(tour.w.id, tour);
      // Die gespeicherte Karte passt nicht mehr zur neuen Linie.
      if (alt && alt.w.id === tour.w.id && alt.w.linie !== tour.w.linie) await vergissKarte(tour.w.id);
      onTour(tour);
      return true;
    } catch (e) {
      console.error("Tour", e);
      setFehler(e instanceof Lesefehler ? e.message : "Das hat nicht geklappt. Versuch es noch einmal.");
      return false;
    } finally {
      setLaeuft(undefined);
    }
  };
  const speichere = async (id?: string) => {
    if (!weg?.hoehen) return;
    const { hoehen, linie } = weg;
    const tour = () => baueTour({ id, name: p.name, route: "Eigene Tour", linie, masse: { ...weg, hoehen }, punkte });
    if (await erledige("speichert", tour)) p.beginneNeu();
  };
  const fertig = zustand === "ruht" && Boolean(weg?.hoehen) && !laeuft;
  const rund = punkte.length > 1 && punkte[0].lon === punkte.at(-1)!.lon && punkte[0].lat === punkte.at(-1)!.lat;

  return (
    <>
      <section aria-labelledby="planen">
        <h2 id="planen">{alt ? `«${titel(alt.w)}» ändern` : "Eigene Route"}</h2>
        {punkte.length === 0 && (
          <p>
            Tippe auf der Karte an, wo du losgehst und wo du durchwillst. Dazwischen folgt die Route den Wegen. Du kannst
            oben auch nach Orten suchen.
          </p>
        )}
        {punkte.length === 1 && <p>Der Start steht. Tippe jetzt das nächste Ziel an.</p>}
        {punkte.length > 1 && (
          <p className="leise">Zieh einen Punkt, um ihn zu verschieben. Tippe auf die Route, um einen einzufügen.</p>
        )}
        {p.voll && <p className="warnung">Mehr als {HOECHSTENS} Punkte gehen nicht. Speichere den Rest als zweite Tour.</p>}

        <ol className="wegpunkte">
          {punkte.map((q, i) => {
            const abstand = daneben.get(i) ?? 0;
            const name = q.name ?? (i === 0 ? "Start" : i === punkte.length - 1 ? "Ziel" : `Punkt ${i + 1}`);
            return (
              <li key={i}>
                <span className="nummer">{i + 1}</span>
                <span>
                  {name}
                  {abstand > 100 && <small>Der nächste Weg ist {distanz(abstand)} entfernt</small>}
                </span>
                {i > 0 && weg?.abschnitte.length === punkte.length && (
                  <span className="meter">nach {distanz(weg.abschnitte[i])}</span>
                )}
                <button type="button" className="weg" aria-label={`${name} entfernen`} onClick={() => p.entferne(i)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ol>

        {(punkte.length > 0 || p.kannZurueck) && (
          <div className="knoepfe">
            <button type="button" disabled={!p.kannZurueck} onClick={p.zurueck}>
              Rückgängig
            </button>
            <button type="button" disabled={punkte.length < 2 || rund || p.voll} onClick={p.zumStart}>
              Zurück zum Start
            </button>
            <button type="button" disabled={punkte.length < 2} onClick={p.kehreUm}>
              Umkehren
            </button>
            <button type="button" disabled={punkte.length === 0} onClick={p.beginneNeu}>
              Neu beginnen
            </button>
          </div>
        )}

        <p role="status">{zustand === "sucht" && "Weg wird gesucht …"}</p>
        {zustand === "fehler" && (
          <p role="alert" className="warnung">
            Zwischen diesen Punkten lässt sich gerade kein Weg finden. Die Karte zeigt nur Luftlinien.{" "}
            <button type="button" className="textknopf" onClick={p.nochmal}>
              Noch einmal versuchen
            </button>
          </p>
        )}
        {weg && (
          <>
            <dl className="werte">
              <div>
                <dt>Gehzeit</dt>
                <dd>{dauer(weg.minuten)}</dd>
              </div>
              <div>
                <dt>Länge</dt>
                <dd>{kilometer(weg.meter)}</dd>
              </div>
              {weg.hoehen && (
                <>
                  <div>
                    <dt>Aufstieg</dt>
                    <dd>{weg.hoehen.auf} m</dd>
                  </div>
                  <div>
                    <dt>Abstieg</dt>
                    <dd>{weg.hoehen.ab} m</dd>
                  </div>
                </>
              )}
            </dl>
            {weg.hoehen ? (
              <Hoehenprofil w={{ ...weg.hoehen, meter: weg.meter }} onZeiger={onZeiger} />
            ) : (
              <p role="alert" className="warnung">
                Die Höhen fehlen gerade, die Gehzeit gilt für flaches Gelände. Speichern geht erst mit Höhen.{" "}
                <button type="button" className="textknopf" onClick={p.nochmal}>
                  Noch einmal versuchen
                </button>
              </p>
            )}
            <form
              className="speichern"
              onSubmit={(e) => {
                e.preventDefault();
                speichere(alt && p.id);
              }}
            >
              <label>
                Name (freiwillig)
                <input type="text" maxLength={120} value={p.name} onChange={(e) => p.benenne(e.target.value)} />
              </label>
              <button type="submit" className="knopf" disabled={!fertig}>
                {laeuft === "speichert" ? "Wird gespeichert …" : alt ? "Änderungen speichern" : "Tour speichern"}
              </button>
              {alt && (
                <button type="button" className="textknopf" disabled={!fertig} onClick={() => speichere()}>
                  Als neue Tour speichern
                </button>
              )}
            </form>
          </>
        )}
      </section>

      <section aria-labelledby="touren">
        <h2 id="touren">Meine Touren</h2>
        {eigene.length === 0 && <p>Hier landen deine gespeicherten Routen und Touren aus GPX-Dateien.</p>}
        <ul className="touren">
          {eigene.map((t) => (
            <li key={t.w.id}>
              <button type="button" onClick={() => onTour(t)}>
                <small>{t.w.route}</small>
                <strong>{titel(t.w)}</strong>
                <span>
                  {dauer(t.aufnahme ? unterwegs(t.aufnahme) : t.w.minuten)}, {kilometer(t.w.meter)}, {t.w.auf} m Aufstieg
                </span>
              </button>
            </li>
          ))}
        </ul>
        {fehler && (
          <p role="alert" className="warnung">
            {fehler}
          </p>
        )}
        <label className="knopf datei">
          {laeuft === "liest" ? "Datei wird gelesen …" : "GPX-Datei öffnen"}
          <input
            type="file"
            // Android kennt die Endung oft nicht und liesse die Dateien in der App nicht auswählen.
            accept={APP ? undefined : ".gpx,application/gpx+xml"}
            disabled={!bereit || Boolean(laeuft)}
            onChange={(e) => {
              const [datei] = e.target.files ?? [];
              // Sonst liesse sich dieselbe Datei kein zweites Mal wählen.
              e.target.value = "";
              if (datei) erledige("liest", () => liesGpx(datei));
            }}
          />
        </label>
        <p className="leise">Bei Aufnahmen von der Uhr siehst du auch Zeiten, Pausen und Tempo.</p>
        <p className="leise">Touren liegen nur auf diesem Gerät. Der Abgleich zwischen Geräten kommt mit dem Login.</p>
      </section>
    </>
  );
}
