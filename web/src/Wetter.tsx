import { useEffect, useMemo, useState } from "react";
import { type Schiessplatz, schiessplaetzeAn } from "./bund";
import { minutes_along, sun_times, water_l, weather_tips } from "./core/core";
import { morgen, spaeter } from "./fahrplan";
import { alsDatum, heute } from "./speicher";
import { stelleAuf } from "./linie";
import { dauer, linieVon, type Wanderung } from "./wanderungen";

const TAG = 86_400_000;
/** So viele Tage im Voraus gibt es eine Vorhersage. */
const VORAUS = 15;
/** Danach wird die Tabelle unleserlich und die Tour ist ohnehin mehrtägig. */
const LAENGSTENS = 24;

/** Wettercodes der WMO, jeder gilt bis zum nächsten */
const WETTER: [number, string][] = [
  [0, "klar"],
  [1, "sonnig"],
  [2, "teils bewölkt"],
  [3, "bewölkt"],
  [45, "Nebel"],
  [51, "Niesel"],
  [56, "Eisregen"],
  [61, "Regen"],
  [66, "Eisregen"],
  [71, "Schnee"],
  [80, "Schauer"],
  [85, "Schneeschauer"],
  [95, "Gewitter"],
];

type Stunde = { /** Volle Stunde als JJJJ-MM-TTThh:mm */ wann: string; minuten: number; hoehe: number; lon: number; lat: number };
type Werte = { grad: number; gefuehlt: number; regen: number; boeen: number; uv: number; code: number };

/** Wo man in jeder Stunde etwa ist. Die Pause verteilt sich gleichmässig. */
function stundenplan(w: Wanderung, start: string, pause: number): Stunde[] {
  const zeiten = minutes_along(Float64Array.from(w.profil), w.meter, w.minuten);
  const gesamt = Math.max(1, w.minuten + pause);
  const beginn = Date.parse(`${start}:00Z`);
  const ende = beginn + gesamt * 60_000;
  const stunden: Stunde[] = [];
  for (let t = Math.floor(beginn / 3_600_000) * 3_600_000; t < ende; t += 3_600_000) {
    const [von, bis] = [Math.max(t, beginn), Math.min(t + 3_600_000, ende)];
    const gegangen = (((von + bis) / 2 - beginn) / 60_000) * (w.minuten / gesamt);
    const i = Math.max(0, zeiten.findIndex((z) => z >= gegangen));
    const [lon, lat] = stelleAuf(linieVon(w), i / (w.profil.length - 1));
    stunden.push({ wann: new Date(t).toISOString().slice(0, 16), minuten: (bis - von) / 60_000, hoehe: w.profil[i], lon, lat });
  }
  return stunden;
}

async function vorhersage(stunden: Stunde[], signal: AbortSignal): Promise<Werte[]> {
  const frage = new URLSearchParams({
    latitude: stunden.map((s) => s.lat.toFixed(3)).join(),
    longitude: stunden.map((s) => s.lon.toFixed(3)).join(),
    elevation: stunden.map((s) => s.hoehe).join(),
    hourly: "temperature_2m,apparent_temperature,precipitation,wind_gusts_10m,uv_index,weather_code",
    timezone: "Europe/Zurich",
    start_hour: stunden[0].wann,
    end_hour: spaeter(stunden.at(-1)!.wann, 60),
  });
  const antwort = await fetch(`https://api.open-meteo.com/v1/forecast?${frage}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
  });
  if (!antwort.ok) throw new Error(`Wetter: HTTP ${antwort.status}`);
  const daten = await antwort.json();
  const orte: { hourly: Record<string, (number | null)[]> }[] = Array.isArray(daten) ? daten : [daten];
  return orte.map(({ hourly: h }, i) => ({
    grad: h.temperature_2m[i] ?? NaN,
    gefuehlt: h.apparent_temperature[i] ?? NaN,
    // Der Niederschlag gilt jeweils für die Stunde davor.
    regen: h.precipitation[i + 1] ?? NaN,
    boeen: h.wind_gusts_10m[i] ?? NaN,
    uv: h.uv_index[i] ?? NaN,
    code: h.weather_code[i] ?? NaN,
  }));
}

/** Millisekunden als Schweizer Zeit in der Form JJJJ-MM-TTThh:mm */
const inSchweizerZeit = (ms: number) =>
  new Date(ms).toLocaleString("sv", { timeZone: "Europe/Zurich" }).slice(0, 16).replace(" ", "T");
const uhr = (wann: string) => wann.slice(11, 16);
const rund = (n: number) => (Number.isFinite(n) ? String(Math.round(n)).replace("-", "−") : "–");
const komma = (n: number) => String(n).replace(".", ",");

export function Wetter({ w }: { w: Wanderung }) {
  const [start, setStart] = useState(morgen);
  const [pause, setPause] = useState(() => Math.round(w.minuten / 60) * 10);
  const [wetter, setWetter] = useState<Werte[] | "laedt" | "fehler">("laedt");
  const [plaetze, setPlaetze] = useState<Schiessplatz[] | "fehler">();

  const gueltig = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start);
  const stunden = useMemo(() => (gueltig ? stundenplan(w, start, pause) : []), [w, start, pause]);
  const tag = start.slice(0, 10);
  const inTagen = (Date.parse(tag) - Date.parse(heute())) / TAG;
  const vorhersagbar = gueltig && inTagen >= 0 && inTagen <= VORAUS;

  useEffect(() => {
    if (!vorhersagbar) return;
    setWetter("laedt");
    const abbruch = new AbortController();
    // Beim Einstellen der Zeit ändert sich der Wert mehrmals kurz hintereinander.
    const warten = setTimeout(() => {
      vorhersage(stunden.slice(0, LAENGSTENS), abbruch.signal).then(setWetter, (e) => {
        if (abbruch.signal.aborted) return;
        console.error("Wetter", e);
        setWetter("fehler");
      });
    }, 500);
    return () => {
      clearTimeout(warten);
      abbruch.abort();
    };
  }, [stunden, vorhersagbar]);

  useEffect(() => {
    const abbruch = new AbortController();
    schiessplaetzeAn(linieVon(w), AbortSignal.any([abbruch.signal, AbortSignal.timeout(12_000)])).then(setPlaetze, (e) => {
      if (abbruch.signal.aborted) return;
      console.error("Schiessanzeigen", e);
      setPlaetze("fehler");
    });
    return () => abbruch.abort();
  }, [w]);

  const werte = vorhersagbar && Array.isArray(wetter) ? wetter : undefined;
  const zahlen = Float64Array.from(
    stunden.flatMap((s, i) => {
      const v = werte?.[i];
      const stunde = Number(s.wann.slice(11, 13));
      return v ? [s.minuten, stunde, v.gefuehlt, v.uv, v.boeen, v.regen, v.code] : [s.minuten, stunde, NaN, NaN, NaN, NaN, NaN];
    }),
  );
  const tipps = werte ? weather_tips(zahlen) : [];
  const ankunft = gueltig ? spaeter(start, w.minuten + pause) : "";

  const alle = Array.isArray(plaetze) ? plaetze : [];
  const scharf = alle
    .map((platz) => ({ platz, termine: platz.termine.filter((t) => t.tag === tag && t.schiesst) }))
    .filter((s) => s.termine.length > 0);
  const ruhig = alle.filter((p) => !scharf.some((s) => s.platz === p));

  // Es zählt das Licht am Ziel, am Tag des Starts.
  const [lon, lat] = linieVon(w).at(-1)!;
  const [auf, unter] = gueltig ? Array.from(sun_times(lon, lat, Date.parse(tag) / TAG), inSchweizerZeit) : [];
  const zuSpaet = unter !== undefined && ankunft > unter;
  const letzter = zuSpaet && spaeter(unter, -(w.minuten + pause));

  return (
    <section aria-labelledby="wetter" className="wetter">
      <h3 id="wetter">Wetter und Vorbereitung</h3>
      <div className="fahrplan">
        <label>
          Start
          <input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          Pausen
          <select value={pause} onChange={(e) => setPause(Number(e.target.value))}>
            {[...new Set([0, 15, 30, 60, 90, 120, pause])]
              .sort((a, b) => a - b)
              .map((m) => (
                <option key={m} value={m}>
                  {m ? dauer(m) : "keine"}
                </option>
              ))}
          </select>
        </label>
      </div>
      {!gueltig && <p>Wähle Datum und Uhrzeit für den Start.</p>}
      {gueltig && (
        <>
          <dl className="werte">
            <div>
              <dt>Am Ziel</dt>
              <dd>
                {ankunft.slice(0, 10) !== tag && `${alsDatum(ankunft.slice(0, 10))}, `}
                {uhr(ankunft)}
              </dd>
            </div>
            <div>
              <dt>Wasser</dt>
              <dd>{komma(water_l(zahlen))} l</dd>
            </div>
            {unter && (
              <div>
                <dt>Sonne bis</dt>
                <dd>{uhr(unter)}</dd>
              </div>
            )}
          </dl>
          {zuSpaet && (
            <p className="warnung">
              Du kommst erst nach Sonnenuntergang an.{" "}
              {letzter && letzter > auf
                ? `Geh spätestens um ${uhr(letzter)} los oder nimm eine Stirnlampe mit.`
                : "Nimm eine Stirnlampe mit oder teile die Tour auf."}
            </p>
          )}
          {/* Etwa eine halbe Stunde vor Sonnenaufgang wird es hell genug. */}
          {auf && spaeter(start, 30) < auf && <p className="warnung">Beim Start ist es noch dunkel, die Sonne geht um {uhr(auf)} auf.</p>}
          {scharf.map(({ platz: s, termine }) => (
            <p key={s.name} role="note" className="warnung">
              <strong>Achtung, hier schiesst die Armee</strong>
              <span>
                {s.name}: {termine.map((t) => t.zeit || "ganzer Tag").join(", ")}. Geh dann nicht durch dieses Gebiet.{" "}
                {s.telefon && `Auskunft: ${s.telefon}. `}
                {s.web && (
                  <a href={s.web} target="_blank" rel="noopener">
                    Schiessanzeige
                  </a>
                )}
              </span>
            </p>
          ))}
          {ruhig.length > 0 && (
            <p role="note" className="leise">
              Der Weg führt durch {ruhig.length === 1 ? "einen Schiessplatz" : "Schiessplätze"} der Armee:{" "}
              {ruhig.map((s) => s.name).join(", ")}.{" "}
              {ruhig.every((s) => s.termine.some((t) => t.tag === tag))
                ? "An diesem Tag wird dort nicht geschossen."
                : "Für diesen Tag ist noch nicht alles bekannt, die Armee meldet Termine etwa zehn Tage vorher."}
            </p>
          )}
          {plaetze === "fehler" && <p className="leise">Ob die Armee am Weg schiesst, lässt sich gerade nicht abfragen.</p>}

          {!vorhersagbar && (
            <p>
              {inTagen < 0
                ? "Dieser Tag ist vorbei."
                : `Die Vorhersage reicht ${VORAUS} Tage. Das Wasser ist deshalb ohne Hitze gerechnet.`}
            </p>
          )}
          {vorhersagbar && wetter === "laedt" && <p role="status">Vorhersage wird geladen …</p>}
          {vorhersagbar && wetter === "fehler" && (
            <p className="warnung">Die Vorhersage lässt sich gerade nicht laden. Das Wasser ist ohne Hitze gerechnet.</p>
          )}
          {werte && (
            <>
              {tipps.length > 0 && (
                <ul className="tipps">
                  {tipps.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              <table>
                <caption>So wird es dort, wo du dann bist</caption>
                <thead>
                  <tr>
                    <th scope="col">Zeit</th>
                    <th scope="col">Himmel</th>
                    <th scope="col">Grad</th>
                    <th scope="col">Böen</th>
                    <th scope="col">UV</th>
                  </tr>
                </thead>
                <tbody>
                  {werte.map((v, i) => (
                    <tr key={stunden[i]?.wann}>
                      <th scope="row">
                        {uhr(i === 0 ? start : (stunden[i]?.wann ?? ""))}
                        <small>{stunden[i]?.hoehe} m</small>
                      </th>
                      <td>
                        {WETTER.filter(([code]) => code <= v.code).at(-1)?.[1] ?? "–"}
                        {v.regen >= 0.1 && <small>{komma(Number(v.regen.toFixed(1)))} mm</small>}
                      </td>
                      <td>
                        {rund(v.grad)}°{rund(v.gefuehlt) !== rund(v.grad) && <small>gefühlt {rund(v.gefuehlt)}°</small>}
                      </td>
                      <td>
                        {rund(v.boeen)}
                        <small>km/h</small>
                      </td>
                      <td>{rund(v.uv)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stunden.length > LAENGSTENS && <p className="leise">Gezeigt sind die ersten {LAENGSTENS} Stunden.</p>}
              {inTagen > 5 && <p className="leise">So weit voraus ist die Vorhersage unsicher. Schau kurz vorher noch einmal.</p>}
            </>
          )}
          <p className="leise">
            Wetter:{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener">
              Open-Meteo
            </a>{" "}
            (CC BY 4.0). Wasser: ein halber Liter pro Stunde, bei Hitze bis zu einem ganzen. In Tälern ist die Sonne früher weg.
          </p>
        </>
      )}
    </section>
  );
}
