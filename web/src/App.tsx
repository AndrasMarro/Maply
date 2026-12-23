import type { Map as MapLibre } from "maplibre-gl";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Reise, useAusflug, zieheIdee } from "./ausflug";
import { Ausflugsideen } from "./Ausflugsideen";
import { type Mitte, UMKREISE, useAuswahl } from "./auswahl";
import tour from "./beispieltour.json";
import { Beispieltour } from "./Beispieltour";
import { alsDatum, useBesucht } from "./besucht";
import { distances } from "./core/core";
import { GRUNDKARTEN, type Grundkarte } from "./ebenen";
import { istBreit, Karte, rahmenUm, umkreisRahmen, zeigePunkt, zeigeRahmen } from "./Karte";
import { kern } from "./kern";
import { MeineOrte } from "./MeineOrte";
import { ALLTAG, type Art, ARTEN, type Daten, type Datei, hatText, ladeOrte, MILITAER, type Ort, SYMBOL } from "./orte";
import { distanz, Ortskarte } from "./Ortskarte";
import { type Stelle, Suche } from "./Suche";
import { useThema } from "./thema";

type Treffer = { ort: Ort; meter?: number };

const PRO_SEITE = 40;
const KEINE: Ort[] = [];

export function App() {
  const [auswahl, aendere] = useAuswahl();
  const { arten, nurText, km, mitte, grundkarte, wege, thema } = auswahl;
  const { dunkel, naechstes } = useThema(thema);
  const { besuche, schalte: schalteBesuch, ungesichert } = useBesucht();
  // Haken reagieren sofort, Liste und Karte folgen. Bei 30 000 Orten hängt sonst ein langsames Handy.
  const filter = useDeferredValue(auswahl);
  const [daten, setDaten] = useState<Partial<Record<Datei, Daten | "fehler">>>({});
  const [kernStand, setKernStand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [ort, setOrt] = useState<Ort>();
  const [stelle, setStelle] = useState<Stelle>();
  const [offen, setOffen] = useState(true);
  const [anzahl, setAnzahl] = useState(PRO_SEITE);
  const [meldung, setMeldung] = useState("");
  const karte = useRef<MapLibre>(undefined);
  const inhalt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kern.then(
      () => setKernStand("bereit"),
      () => setKernStand("fehler"),
    );
  }, []);

  // `orte` braucht die Suche immer, den Rest erst, wenn eine Art daraus an ist.
  const dateien = [...new Set<Datei>(["orte", ...arten.map((a) => ARTEN[a].datei)])].sort().join();
  const lade = (datei: Datei) =>
    ladeOrte(datei).then(
      (d) => setDaten((alt) => ({ ...alt, [datei]: d })),
      (e) => {
        console.error("Orte", e);
        setDaten((alt) => ({ ...alt, [datei]: "fehler" }));
      },
    );
  useEffect(() => {
    for (const datei of dateien.split(",") as Datei[]) lade(datei);
  }, [dateien]);
  const fehlend = (dateien.split(",") as Datei[]).filter((d) => daten[d] === "fehler");

  const alle = useMemo(() => Object.values(daten).flatMap((d) => (d === "fehler" ? [] : d.orte)), [daten]);

  const treffer = useMemo<Treffer[]>(() => {
    const { arten, nurText, km, mitte } = filter;
    const an = new Set<Art>(arten);
    const passend = alle.filter((o) => an.has(o.art) && (!nurText || hatText(o)));
    if (!km || !mitte || kernStand !== "bereit") return passend.map((o) => ({ ort: o }));
    const punkte = new Float64Array(passend.length * 2);
    passend.forEach((o, i) => punkte.set([o.lon, o.lat], i * 2));
    const meter = distances(punkte, mitte.lon, mitte.lat);
    return passend
      .map((o, i) => ({ ort: o, meter: meter[i] }))
      .filter((t) => t.meter <= km * 1000)
      .sort((a, b) => a.meter - b.meter);
  }, [alle, filter, kernStand]);
  const orte = useMemo(() => (treffer.length ? treffer.map((t) => t.ort) : KEINE), [treffer]);
  const umkreis = useMemo(() => (km && mitte ? { km, mitte } : undefined), [km, mitte]);

  const bereit = kernStand === "bereit" && Boolean(daten.orte) && daten.orte !== "fehler";
  const ausflug = useAusflug(bereit);
  const idee = useMemo(
    () => ausflug.aktiv && ausflug.idee(ausflug.aktiv),
    [ausflug.aktiv, ausflug.stand, bereit, alle],
  );

  useEffect(() => setAnzahl(PRO_SEITE), [treffer]);
  useEffect(() => {
    // Klammern sind nötig: `scrollTo` gibt in neueren Browsern ein Promise zurück, das React aufrufen würde.
    inhalt.current?.scrollTo(0, 0);
    // Schliesst am Handy die Tastatur und führt Screenreader zum Ort.
    if (ort) inhalt.current?.querySelector("article")?.focus({ preventScroll: true });
  }, [ort]);

  const setzeUmkreis = (neuKm: number, neuMitte: Mitte | undefined) => {
    aendere({ km: neuKm, mitte: neuMitte });
    setMeldung("");
    if (neuKm && neuMitte) zeigeRahmen(karte.current, umkreisRahmen(neuMitte, neuKm));
  };
  const kartenmitte = (): Mitte | undefined => {
    const c = karte.current?.getCenter();
    return c && { name: "die Kartenmitte", lon: c.lng, lat: c.lat };
  };
  const standort = () =>
    new Promise<Mitte | undefined>((fertig) => {
      if (!navigator.geolocation) return fertig(undefined);
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => fertig({ name: "deinen Standort", lon: coords.longitude, lat: coords.latitude }),
        () => fertig(undefined),
        { enableHighAccuracy: true, timeout: 10_000 },
      );
    });
  const zuMir = async () => {
    setMeldung("Standort wird gesucht …");
    const hier = await standort();
    if (hier) setzeUmkreis(km || 10, hier);
    else setMeldung("Dein Standort ist nicht verfügbar. Nimm die Kartenmitte oder such oben einen Ort.");
  };
  const ziehe = async (reise: Reise) => {
    let rundUm = mitte;
    if (reise === "nah" && !rundUm) {
      rundUm = (await standort()) ?? kartenmitte();
      aendere({ mitte: rundUm });
    }
    // Trinkwasser ist kein Ziel. Militärisches kommt nur vor, wenn es eingeschaltet ist.
    const auswahl = alle.filter((o) => o.art !== "wasser" && arten.includes(o.art));
    return zieheIdee(reise, auswahl, besuche, ausflug.stand.gesehen, rundUm);
  };
  const oeffne = (o: Ort, hinfliegen = true) => {
    setOrt(o);
    setStelle(undefined);
    setOffen(true);
    if (hinfliegen || !istBreit()) zeigePunkt(karte.current, o);
  };
  const nimmStelle = (s: Stelle) => {
    setOrt(undefined);
    setStelle(s);
    // Der gesuchte Ort wird gleich die Mitte für den Umkreis.
    const neu = { name: s.name, lon: s.lon, lat: s.lat };
    if (km) setzeUmkreis(km, neu);
    else {
      aendere({ mitte: neu });
      zeigeRahmen(karte.current, s.rahmen, 15);
    }
  };
  const schalte = (art: Art) =>
    aendere({ arten: arten.includes(art) ? arten.filter((a) => a !== art) : [...arten, art] });

  const artSchalter = (art: Art) => (
    <label key={art} className="art">
      <input type="checkbox" checked={arten.includes(art)} onChange={() => schalte(art)} />
      <img src={SYMBOL[art]} alt="" width="26" height="26" />
      <span>{ARTEN[art].name}</span>
    </label>
  );
  const stand = daten.orte !== "fehler" && daten.orte?.stand;

  return (
    <div className={dunkel ? "app dunkel" : "app"}>
      <Karte
        orte={orte}
        gewaehlt={ort ?? stelle}
        umkreis={umkreis}
        grundkarte={grundkarte}
        wege={wege}
        tour={tour.linie}
        ausflug={idee}
        besuche={besuche}
        dunkel={dunkel}
        onWaehle={(o) => oeffne(o, false)}
        onBereit={(k) => {
          karte.current = k;
          if (umkreis) zeigeRahmen(k, umkreisRahmen(umkreis.mitte, umkreis.km));
        }}
      />

      <details className="ebenen">
        <summary>Ebenen</summary>
        <fieldset>
          <legend>Karte</legend>
          {(Object.keys(GRUNDKARTEN) as Grundkarte[]).map((id) => (
            <label key={id}>
              <input type="radio" name="karte" checked={grundkarte === id} onChange={() => aendere({ grundkarte: id })} />
              {GRUNDKARTEN[id].name}
            </label>
          ))}
        </fieldset>
        <label>
          <input type="checkbox" checked={wege} onChange={() => aendere({ wege: !wege })} />
          Wanderwege
        </label>
      </details>

      <div className={offen ? "leiste" : "leiste zu"}>
        <header className="kopf">
          <h1>Maply</h1>
          <button
            type="button"
            className="thema"
            aria-label={dunkel ? "Helles Design" : "Dunkles Design"}
            title={dunkel ? "Helles Design" : "Dunkles Design"}
            onClick={() => aendere({ thema: naechstes })}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              {dunkel ? (
                <path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5v2.5m0 15V22M2 12h2.5m15 0H22M4.9 4.9l1.8 1.8m10.6 10.6 1.8 1.8m0-14.2-1.8 1.8M6.7 17.3l-1.8 1.8" />
              ) : (
                <path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z" />
              )}
            </svg>
          </button>
          <button type="button" className="klappe" aria-expanded={offen} onClick={() => setOffen(!offen)}>
            {offen ? "Karte gross" : "Filter und Liste"}
          </button>
          <Suche orte={alle} onOrt={oeffne} onStelle={nimmStelle} />
        </header>

        <div className="inhalt" ref={inhalt} hidden={!offen}>
          {ort ? (
            <Ortskarte
              ort={ort}
              meter={treffer.find((t) => t.ort === ort)?.meter}
              besuch={besuche[ort.id]}
              ungesichert={ungesichert}
              onBesuch={() => schalteBesuch(ort)}
              onZurueck={() => setOrt(undefined)}
              onUmgebung={() => {
                setOrt(undefined);
                setzeUmkreis(km || 5, { name: ort.name ?? ort.typ, lon: ort.lon, lat: ort.lat });
              }}
            />
          ) : (
            <>
              {fehlend.length > 0 && (
                <p role="alert" className="warnung">
                  Ein Teil der Orte liess sich nicht laden. Die Karte und die Ortssuche funktionieren trotzdem.{" "}
                  <button type="button" className="textknopf" onClick={() => fehlend.forEach(lade)}>
                    Noch einmal versuchen
                  </button>
                </p>
              )}
              <Ausflugsideen
                ausflug={ausflug}
                bereit={bereit}
                mitte={mitte?.name}
                ziehe={ziehe}
                onZeige={(i) => zeigeRahmen(karte.current, rahmenUm(i.flat()), 15)}
                onOrt={oeffne}
              />
              <section aria-labelledby="zeige">
                <h2 id="zeige">Auf der Karte</h2>
                <div className="arten">{ALLTAG.map(artSchalter)}</div>
                <details className="militaer" open={arten.some((a) => MILITAER.includes(a)) || undefined}>
                  <summary>Geschichte und Militär</summary>
                  <div className="arten">{MILITAER.map(artSchalter)}</div>
                </details>
                <label className="haken">
                  <input type="checkbox" checked={nurText} onChange={() => aendere({ nurText: !nurText })} />
                  Nur Orte mit Text zum Lesen
                </label>
              </section>

              <section aria-labelledby="umkreis">
                <h2 id="umkreis">Umkreis</h2>
                <label className="umkreis">
                  <span>{km && mitte ? `Rund um ${mitte.name}` : "Entfernung"}</span>
                  <select value={km} onChange={(e) => setzeUmkreis(Number(e.target.value), mitte ?? kartenmitte())}>
                    <option value={0}>ganze Schweiz</option>
                    {UMKREISE.map((k) => (
                      <option key={k} value={k}>
                        {k} km
                      </option>
                    ))}
                  </select>
                </label>
                <div className="knoepfe">
                  <button type="button" onClick={zuMir}>
                    Mein Standort
                  </button>
                  <button type="button" onClick={() => setzeUmkreis(km || 10, kartenmitte())}>
                    Kartenmitte
                  </button>
                </div>
                <p role="status">{meldung}</p>
                {kernStand === "fehler" && km > 0 && (
                  <p role="alert">Dieser Browser kann den Umkreis nicht berechnen. Du siehst alle Orte.</p>
                )}
              </section>

              {umkreis && kernStand === "bereit" && (
                <section aria-labelledby="treffer">
                  <h2 id="treffer">{treffer.length === 1 ? "1 Ort" : `${treffer.length} Orte`}</h2>
                  {treffer.length === 0 && <p>Hier gibt es nichts zu deiner Auswahl. Nimm mehr Arten oder einen grösseren Umkreis.</p>}
                  <ul className="liste">
                    {treffer.slice(0, anzahl).map(({ ort: o, meter }) => (
                      <li key={o.id}>
                        <button type="button" onClick={() => oeffne(o)}>
                          <img src={SYMBOL[o.art]} alt="" width="26" height="26" />
                          <span>
                            {o.name ?? o.typ}
                            <small>{[o.name && o.typ, o.jahr].filter(Boolean).join(", ")}</small>
                          </span>
                          {meter !== undefined && <span className="meter">{distanz(meter)}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {treffer.length > anzahl && (
                    <button type="button" className="knopf" onClick={() => setAnzahl(anzahl + PRO_SEITE)}>
                      Weitere Orte zeigen
                    </button>
                  )}
                </section>
              )}

              <MeineOrte
                besuche={besuche}
                onOrt={oeffne}
                onZeige={(besuchte) => zeigeRahmen(karte.current, rahmenUm(besuchte), 13)}
              />
              <Beispieltour
                onZeige={() => zeigeRahmen(karte.current, rahmenUm(tour.linie.map(([lon, lat]) => ({ lon, lat }))))}
              />
              <p className="leise">
                Prüfe vor dem Start Wetter, Saison und Sperrungen.
                {stand && ` Stand der Orte: ${alsDatum(stand)}`}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
