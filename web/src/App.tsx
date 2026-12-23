import type { Map as MapLibre } from "maplibre-gl";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Reise, useAusflug, useFusswege, zieheIdee } from "./ausflug";
import { Ausflugsideen } from "./Ausflugsideen";
import { type Mitte, useAuswahl } from "./auswahl";
import { useBesucht } from "./besucht";
import { distances } from "./core/core";
import { ALLE_EBENEN, EBENEN, GRUNDKARTEN, type Grundkarte } from "./ebenen";
import { Gebiet } from "./Gebiet";
import { Hoehepunkte } from "./Hoehepunkte";
import { jetzt } from "./jahreszeit";
import { type KantonFlaeche, ladeKantone } from "./kantone";
import {
  istBreit,
  Karte,
  rahmenKanton,
  rahmenLinie,
  rahmenUm,
  SCHWEIZ,
  setzeZeiger,
  umkreisRahmen,
  zeigePunkt,
  zeigeRahmen,
} from "./Karte";
import { kern } from "./kern";
import { MeineOrte } from "./MeineOrte";
import { Vorhabenliste } from "./Vorhabenliste";
import { useMerkliste, type Vorhaben } from "./merkliste";
import {
  ALLTAG,
  type Art,
  ARTEN,
  type Daten,
  type Datei,
  hatText,
  ladeOrte,
  macheBekannt,
  MILITAER,
  type Ort,
  SYMBOL,
} from "./orte";
import { distanz, Ortskarte } from "./Ortskarte";
import { alsDatum } from "./speicher";
import { type Stelle, Suche } from "./Suche";
import { useThema } from "./thema";
import { Tourenseite } from "./Tourenseite";
import { Tourenliste } from "./Tourenliste";
import { ladeWanderungen, linieVon, OHNE_FILTER, stelleAuf, suche, type Wanderung } from "./wanderungen";

type Treffer = { ort: Ort; meter?: number };

const REITER = { entdecken: "Entdecken", wandern: "Wandern", meine: "Meine" } as const;
type Reiter = keyof typeof REITER;

const PRO_SEITE = 40;
const KEINE: Ort[] = [];
/** Kein Ziel für einen Ausflug */
const NEBENBEI: Art[] = ["wasser", "wirtschaft", "unterkunft"];

export function App() {
  const [auswahl, aendere] = useAuswahl();
  const { arten, nurText, km, mitte, kanton, grundkarte, ebenen, thema } = auswahl;
  const { dunkel, naechstes } = useThema(thema);
  const { besuche, schalte: schalteBesuch, ungesichert } = useBesucht();
  const liste = useMerkliste();
  // Haken reagieren sofort, Liste und Karte folgen. Bei 30 000 Orten hängt sonst ein langsames Handy.
  const filter = useDeferredValue(auswahl);
  const [daten, setDaten] = useState<Partial<Record<Datei, Daten | "fehler">>>({});
  const [kernStand, setKernStand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [kantone, setKantone] = useState<KantonFlaeche[]>([]);
  const [wanderungen, setWanderungen] = useState<Wanderung[] | "fehler">();
  const [tourFilter, setTourFilter] = useState(OHNE_FILTER);
  const [saison, setSaison] = useState(() => jetzt());
  const [reiter, setReiter] = useState<Reiter>("entdecken");
  const [ort, setOrt] = useState<Ort>();
  const [wanderung, setWanderung] = useState<Wanderung>();
  const [stelle, setStelle] = useState<Stelle>();
  const [offen, setOffen] = useState(true);
  const [anzahl, setAnzahl] = useState(PRO_SEITE);
  const [meldung, setMeldung] = useState("");
  const [bereiteKarte, setBereiteKarte] = useState<MapLibre>();
  const karte = useRef<MapLibre>(undefined);
  const inhalt = useRef<HTMLDivElement>(null);
  /** So weit war die Übersicht gescrollt, bevor sich ein Ort oder eine Wanderung öffnete */
  const rollstand = useRef(0);

  const ladeRouten = () =>
    ladeWanderungen().then(setWanderungen, (e) => {
      console.error("Wanderungen", e);
      setWanderungen("fehler");
    });
  useEffect(() => {
    ladeRouten();
    ladeKantone().then(setKantone, (e) => console.error("Kantone", e));
  }, []);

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
    const { arten, nurText, km, mitte, kanton } = filter;
    const an = new Set<Art>(arten);
    const passend = alle.filter(
      (o) => an.has(o.art) && (!nurText || hatText(o)) && (!kanton || o.kanton === kanton),
    );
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
  const sichtbar = useMemo(() => alle.filter((o) => arten.includes(o.art)), [alle, arten]);
  const umkreis = useMemo(() => (km && mitte ? { km, mitte } : undefined), [km, mitte]);

  const routen = Array.isArray(wanderungen) ? wanderungen : undefined;
  const funde = useMemo(
    () => suche(routen ?? [], tourFilter, saison, { kanton, umkreis: kernStand === "bereit" ? umkreis : undefined }),
    [routen, tourFilter, saison, kanton, umkreis, kernStand],
  );
  const aufKarte = useMemo(
    () => (reiter === "wandern" ? funde.map((f) => f.w) : (routen ?? [])),
    [reiter, funde, routen],
  );
  const verzeichnis = useMemo(() => {
    const etappen = new Map<string, number>();
    for (const { route } of routen ?? []) etappen.set(route, (etappen.get(route) ?? 0) + 1);
    return [...etappen].map(([route, etappen]) => ({ route, etappen }));
  }, [routen]);

  const bereit = kernStand === "bereit" && Boolean(daten.orte) && daten.orte !== "fehler";
  const ausflug = useAusflug(bereit);
  const idee = useMemo(
    () => ausflug.aktiv && ausflug.idee(ausflug.aktiv),
    [ausflug.aktiv, ausflug.stand, bereit, alle],
  );
  const fusswege = useFusswege(idee);
  const gezeigteIdee = reiter === "entdecken" && !wanderung ? idee : undefined;

  useEffect(() => setAnzahl(PRO_SEITE), [treffer]);
  useEffect(() => {
    // Klammern sind nötig: `scrollTo` gibt in neueren Browsern ein Promise zurück, das React aufrufen würde.
    inhalt.current?.scrollTo(0, ort || wanderung ? 0 : rollstand.current);
    // Schliesst am Handy die Tastatur und führt Screenreader zum Ort.
    if (ort || wanderung) {
      inhalt.current?.querySelector<HTMLElement>("article:not([hidden] *)")?.focus({ preventScroll: true });
    }
  }, [ort, wanderung]);

  const zeigeKanton = (kurz?: string) => {
    const flaeche = kantone.find((k) => k.properties.kurz === kurz);
    if (flaeche) zeigeRahmen(karte.current, rahmenKanton(flaeche));
  };
  // Der gespeicherte Kanton, sobald Karte und Grenzen da sind
  useEffect(() => {
    if (bereiteKarte && kantone.length) zeigeKanton(kanton);
  }, [bereiteKarte, kantone]);

  const schliesse = () => {
    setOrt(undefined);
    setWanderung(undefined);
  };
  const waehleReiter = (r: Reiter) => {
    rollstand.current = 0;
    if (!ort && !wanderung) inhalt.current?.scrollTo(0, 0);
    schliesse();
    setReiter(r);
    setOffen(true);
  };
  const setzeKanton = (kurz?: string) => {
    aendere({ kanton: kurz, km: 0 });
    setMeldung("");
    if (kurz) zeigeKanton(kurz);
    else zeigeRahmen(karte.current, SCHWEIZ);
  };
  /** Kanton und Umkreis schliessen sich aus, sonst weiss niemand mehr, warum die Liste leer ist. */
  const setzeUmkreis = (neuKm: number, neuMitte: Mitte | undefined) => {
    aendere({ km: neuKm, mitte: neuMitte, ...(neuKm ? { kanton: undefined } : {}) });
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
    // Militärisches kommt nur vor, wenn es eingeschaltet ist.
    const auswahl = sichtbar.filter(
      (o) => !NEBENBEI.includes(o.art) && (reise === "nah" || !kanton || o.kanton === kanton),
    );
    return zieheIdee(reise, auswahl, besuche, ausflug.stand.gesehen, saison, rundUm);
  };
  /** Führt etwas aus dem gewählten Kanton hinaus, gilt wieder die ganze Schweiz. Sonst bliebe es blass. */
  const verlasse = (kantone: (string | undefined)[]) => {
    if (kanton && kantone.some((k) => k !== kanton)) aendere({ kanton: undefined });
  };
  const merkeRollstand = () => {
    if (!ort && !wanderung) rollstand.current = inhalt.current?.scrollTop ?? 0;
  };
  const oeffneWanderung = (w: Wanderung) => {
    merkeRollstand();
    if (kanton && !w.kantone.includes(kanton)) verlasse(w.kantone);
    setOrt(undefined);
    setStelle(undefined);
    setWanderung(w);
    setOffen(true);
    zeigeRahmen(karte.current, rahmenLinie(linieVon(w)));
  };
  const zeigeWanderungen = (ws: Wanderung[]) => {
    if (ws.length) zeigeRahmen(karte.current, rahmenLinie(ws.flatMap(linieVon)));
  };
  const zeigeRoute = (route: string) => {
    const etappen = (routen ?? []).filter((w) => w.route === route);
    if (etappen.length === 1) return oeffneWanderung(etappen[0]);
    waehleReiter("wandern");
    verlasse(etappen.flatMap((w) => w.kantone));
    setTourFilter({ ...tourFilter, route });
    zeigeWanderungen(etappen);
  };
  const oeffneVorhaben = (v: Vorhaben) => {
    if (v.ort) return oeffne(v.ort);
    if (v.wanderung) {
      const w = routen?.find((w) => w.id === v.wanderung!.id);
      if (w) oeffneWanderung(w);
    } else if (v.idee) {
      const { reise, tage } = v.idee;
      macheBekannt(tage.flat());
      verlasse(tage.flat().map((o) => o.kanton));
      ausflug.merke(reise, tage);
      ausflug.setAktiv(reise);
      waehleReiter("entdecken");
      zeigeRahmen(karte.current, rahmenUm(tage.flat()), 15);
    }
  };
  const oeffne = (o: Ort, hinfliegen = true) => {
    merkeRollstand();
    verlasse([o.kanton]);
    setOrt(o);
    setStelle(undefined);
    setOffen(true);
    if (hinfliegen || !istBreit()) zeigePunkt(karte.current, o);
  };
  const nimmStelle = (s: Stelle) => {
    schliesse();
    setStelle(s);
    // Der gesuchte Ort wird gleich die Mitte für den Umkreis.
    const neu = { name: s.name, lon: s.lon, lat: s.lat };
    if (km) setzeUmkreis(km, neu);
    else {
      aendere({ mitte: neu, kanton: undefined });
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
  const gebiet = (
    <Gebiet
      auswahl={auswahl}
      meldung={meldung}
      onKanton={setzeKanton}
      onUmkreis={(k) => setzeUmkreis(k, mitte ?? kartenmitte())}
      onStandort={zuMir}
      onKartenmitte={() => setzeUmkreis(km || 10, kartenmitte())}
    />
  );

  return (
    <div className={dunkel ? "app dunkel" : "app"}>
      <Karte
        orte={orte}
        gewaehlt={ort ?? stelle}
        umkreis={umkreis}
        grundkarte={grundkarte}
        ebenen={ebenen}
        kantone={kantone}
        kanton={kanton}
        routen={aufKarte}
        routenUeberall={reiter === "wandern"}
        tour={wanderung}
        ausflug={gezeigteIdee}
        fusswege={fusswege}
        besuche={besuche}
        dunkel={dunkel}
        onWaehle={(o) => oeffne(o, false)}
        onWanderung={(id) => {
          const w = routen?.find((w) => w.id === id);
          if (w) oeffneWanderung(w);
        }}
        onKanton={(kurz) => {
          if (kurz === kanton) return;
          rollstand.current = 0;
          schliesse();
          setOffen(true);
          setzeKanton(kurz);
        }}
        onBereit={(k) => {
          karte.current = k;
          setBereiteKarte(k);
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
        <fieldset>
          <legend>Darüber</legend>
          {ALLE_EBENEN.map((id) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={ebenen.includes(id)}
                onChange={() =>
                  aendere({ ebenen: ebenen.includes(id) ? ebenen.filter((e) => e !== id) : [...ebenen, id] })
                }
              />
              {EBENEN[id]}
            </label>
          ))}
        </fieldset>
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
          <Suche
            orte={alle}
            routen={verzeichnis}
            onOrt={oeffne}
            onStelle={nimmStelle}
            onRoute={zeigeRoute}
          />
        </header>
        <nav className="reiter" aria-label="Bereiche">
          {(Object.keys(REITER) as Reiter[]).map((r) => (
            <button key={r} type="button" aria-current={reiter === r ? "page" : undefined} onClick={() => waehleReiter(r)}>
              {REITER[r]}
            </button>
          ))}
        </nav>

        <div className="inhalt" ref={inhalt} hidden={!offen}>
          {ort && (
            <Ortskarte
              key={ort.id}
              ort={ort}
              liste={liste}
              meter={treffer.find((t) => t.ort === ort)?.meter}
              besuch={besuche[ort.id]}
              ungesichert={ungesichert}
              onBesuch={() => schalteBesuch(ort)}
              onZurueck={() => setOrt(undefined)}
              onUmgebung={() => {
                waehleReiter("entdecken");
                setzeUmkreis(km || 5, { name: ort.name ?? ort.typ, lon: ort.lon, lat: ort.lat });
              }}
            />
          )}
          {wanderung && (
            <div hidden={Boolean(ort)}>
              <Tourenseite
                key={wanderung.id}
                w={wanderung}
                alle={routen ?? []}
                orte={sichtbar}
                kernBereit={kernStand === "bereit"}
                liste={liste}
                onZurueck={() => setWanderung(undefined)}
                onOrt={oeffne}
                onWanderung={oeffneWanderung}
                onRoute={zeigeRoute}
                onZeiger={(anteil) =>
                  setzeZeiger(karte.current, anteil === undefined ? undefined : stelleAuf(linieVon(wanderung), anteil))
                }
              />
            </div>
          )}
          {/* Bleibt im Hintergrund bestehen, damit nach «Zurück» alles noch offen und geladen ist. */}
          <div className="blatt" hidden={Boolean(ort || wanderung)}>
            {reiter === "wandern" && (
              <>
                {!tourFilter.route && gebiet}
                {wanderungen === undefined && <p role="status">Wanderungen werden geladen …</p>}
                {wanderungen === "fehler" && (
                  <p role="alert" className="warnung">
                    Die Wanderungen liessen sich nicht laden.{" "}
                    <button type="button" className="textknopf" onClick={ladeRouten}>
                      Noch einmal versuchen
                    </button>
                  </p>
                )}
                {routen && (
                  <Tourenliste
                    funde={funde}
                    filter={tourFilter}
                    onFilter={setTourFilter}
                    saison={saison}
                    onSaison={setSaison}
                    onOeffne={oeffneWanderung}
                    onZeige={() => zeigeWanderungen(funde.map((f) => f.w))}
                  />
                )}
                <p className="leise">
                  Routen: Wanderland Schweiz (ASTRA). Prüfe vor dem Start Wetter, Schnee und Sperrungen.
                </p>
              </>
            )}
            {reiter === "meine" && (
              <>
                <Vorhabenliste
                  liste={liste}
                  besuche={besuche}
                  saison={jetzt()}
                  onOeffne={oeffneVorhaben}
                  onBesuch={(v) => v.ort && schalteBesuch(v.ort)}
                />
                <MeineOrte
                  besuche={besuche}
                  touren={Object.values(liste.werte).filter((v) => v.wanderung && v.erledigt)}
                  onOrt={oeffne}
                  onZeige={(besuchte) => zeigeRahmen(karte.current, rahmenUm(besuchte), 13)}
                />
                <p className="leise">
                  Merkliste und Besuche liegen nur auf diesem Gerät. Der Abgleich zwischen Geräten kommt mit dem Login.
                </p>
              </>
            )}
            {reiter === "entdecken" && (
              <>
              {fehlend.length > 0 && (
                <p role="alert" className="warnung">
                  Ein Teil der Orte liess sich nicht laden. Die Karte und die Ortssuche funktionieren trotzdem.{" "}
                  <button type="button" className="textknopf" onClick={() => fehlend.forEach(lade)}>
                    Noch einmal versuchen
                  </button>
                </p>
              )}
              {gebiet}
              {kernStand === "fehler" && km > 0 && (
                <p role="alert">Dieser Browser kann den Umkreis nicht berechnen. Du siehst alle Orte.</p>
              )}
              {kanton && bereit && (
                <Hoehepunkte key={kanton} kanton={kanton} orte={alle} onOrt={oeffne} onZu={() => setzeKanton()} />
              )}
              <Ausflugsideen
                saison={saison}
                onSaison={setSaison}
                wege={fusswege}
                liste={liste}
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

              <p className="leise">
                Prüfe vor dem Start Wetter, Saison und Sperrungen.
                {stand && ` Stand der Orte: ${alsDatum(stand)}`}
              </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
