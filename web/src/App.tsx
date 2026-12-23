import type { Map as MapLibre } from "maplibre-gl";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Reise, useAusflug, useFusswege, zieheIdee } from "./ausflug";
import { Ausflugsideen } from "./Ausflugsideen";
import { Auftritt, warDa } from "./Auftritt";
import { Aufnahmeblatt, Aufnahmeknopf, Taschenmodus } from "./Aufnahmeblatt";
import { useAufnahme } from "./aufnahme";
import { type Mitte, useAuswahl } from "./auswahl";
import { useBesucht } from "./besucht";
import { distances } from "./core/core";
import { EBENEN, type Ebene, GRUNDKARTEN, type Grundkarte, GRUPPEN } from "./ebenen";
import { Gebiet } from "./Gebiet";
import { Haltestellenkarte } from "./Haltestellenkarte";
import { Hoehepunkte } from "./Hoehepunkte";
import { jetzt } from "./jahreszeit";
import { type KantonFlaeche, ladeKantone, landVon } from "./kantone";
import { Kantonswahl } from "./Kantonswahl";
import {
  folge,
  istBreit,
  Karte,
  rahmenKanton,
  rahmenLinie,
  rahmenUm,
  setzeZeiger,
  umkreisRahmen,
  zeigePunkt,
  zeigeRahmen,
} from "./Karte";
import { Kartenecke } from "./Kartenecke";
import { vergissKarte } from "./kartenspeicher";
import { kern } from "./kern";
import { useKonto, ZURUECK } from "./konto";
import { Kontobereich } from "./Kontobereich";
import type { Punkt } from "./laden";
import { gepaeck, HIER, LAENDER, LAND, type Land, liegtIn, wechsle } from "./land";
import { stelleAuf } from "./linie";
import { MeineOrte } from "./MeineOrte";
import { Vorhabenliste } from "./Vorhabenliste";
import { useMerkliste, type Vorhaben, vorhabenOrt, vorhabenWanderung } from "./merkliste";
import type { Halt } from "./netz";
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
import { Planen } from "./Planen";
import { usePlanung } from "./planung";
import { alsDatum, lies } from "./speicher";
import { kurzstand, Spielstand } from "./Spielstand";
import { berechne } from "./spielrechnung";
import { useEbene } from "./stapel";
import { type Stelle, Suche } from "./Suche";
import { useThema } from "./thema";
import { Tourenseite } from "./Tourenseite";
import { Tourenliste } from "./Tourenliste";
import { Lesefehler, type Tour, useTouren, type Wegpunkt, werteAus } from "./touren";
import { Verlaufsseite } from "./Verlaufsseite";
import { type Eintrag, VERLAEUFE } from "./verlauf";
import { ladeWanderungen, linieVon, OHNE_FILTER, suche, titel, type Wanderung } from "./wanderungen";
import { Zeichen, type Zeichenname } from "./Zeichen";

type Treffer = { ort: Ort; meter?: number };

const REITER = { entdecken: "Entdecken", wandern: "Wandern", planen: "Planen", meine: "Meine" } as const satisfies Partial<
  Record<Zeichenname, string>
>;
type Reiter = keyof typeof REITER;

const PRO_SEITE = 40;
const KEINE: Ort[] = [];
const KEINE_ROUTEN: Wanderung[] = [];
const KEINE_KANTONE: KantonFlaeche[] = [];
/** Kein Ziel für einen Ausflug */
const NEBENBEI: Art[] = ["wasser", "wirtschaft", "unterkunft"];

export function App() {
  const [auswahl, aendere] = useAuswahl();
  const { arten, nurText, km, mitte, kanton, grundkarte, ebenen, thema } = auswahl;
  const { dunkel, naechstes } = useThema(thema);
  const { besuche, schalte: schalteBesuch, ungesichert } = useBesucht();
  const liste = useMerkliste();
  const touren = useTouren();
  const konto = useKonto();
  // Haken reagieren sofort, Liste und Karte folgen. Bei 30 000 Orten hängt sonst ein langsames Handy.
  const filter = useDeferredValue(auswahl);
  const [daten, setDaten] = useState<Partial<Record<Datei, Daten | "fehler">>>({});
  const [kernStand, setKernStand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [kantone, setKantone] = useState<KantonFlaeche[]>([]);
  const [wanderungen, setWanderungen] = useState<Wanderung[] | "fehler">();
  const [tourFilter, setTourFilter] = useState(OHNE_FILTER);
  const [saison, setSaison] = useState(() => jetzt());
  const [reiter, setReiter] = useState<Reiter>(ZURUECK ? "meine" : "entdecken");
  const [ort, setOrt] = useState<Ort>();
  const [halt, setHalt] = useState<Halt>();
  const [wanderung, setWanderung] = useState<Wanderung>();
  const [stelle, setStelle] = useState<Stelle>();
  const [offen, setOffen] = useState(true);
  const [anzahl, setAnzahl] = useState(PRO_SEITE);
  const [meldung, setMeldung] = useState("");
  const [bereiteKarte, setBereiteKarte] = useState<MapLibre>();
  const [aufnahmeOffen, setAufnahmeOffen] = useState(false);
  const [tasche, setTasche] = useState(false);
  const [imSpiel, setImSpiel] = useState(false);
  const [standOffen, setStandOffen] = useState(false);
  const [spielFehler, setSpielFehler] = useState(false);
  const [verlauf, setVerlauf] = useState<Eintrag>();
  const [wahlOffen, setWahlOffen] = useState(false);
  /** Dieser Kanton stellt sich gerade vor. */
  const [auftritt, setAuftritt] = useState<string>();
  const planung = usePlanung(kernStand === "bereit");
  const aufnahme = useAufnahme(kernStand === "bereit");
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
    const alle = new Map<string, { route: string; anzahl: number; etappen: boolean }>();
    for (const { route, etappe } of routen ?? []) {
      const bisher = alle.get(route);
      // «Panoramaweg» heissen in Österreich viele Wege, die nichts miteinander zu tun haben.
      alle.set(route, { route, anzahl: (bisher?.anzahl ?? 0) + 1, etappen: Boolean(etappe || bisher?.etappen) });
    }
    return [...alle.values()];
  }, [routen]);

  const bereit = kernStand === "bereit" && Boolean(daten.orte) && daten.orte !== "fehler";
  const ausflug = useAusflug(bereit);
  const idee = useMemo(
    () => ausflug.aktiv && ausflug.idee(ausflug.aktiv),
    [ausflug.aktiv, ausflug.stand, bereit, alle],
  );
  const fusswege = useFusswege(idee);
  const gezeigteIdee = reiter === "entdecken" && !wanderung ? idee : undefined;
  const plant = reiter === "planen" && !wanderung && !verlauf;
  const findeTour = (id?: string) => (id ? (touren.werte[id]?.w ?? routen?.find((w) => w.id === id)) : undefined);
  /** Die Tour, der man bei der Aufnahme folgt */
  const begleiter = aufnahme.lauf ? findeTour(aufnahme.lauf.tour) : wanderung;
  const tourlinie = useMemo(() => {
    if (wanderung) return { linie: linieVon(wanderung), weg: true };
    if (begleiter && !(plant && planung.punkte.length > 1)) return { linie: linieVon(begleiter), weg: true };
    if (!plant || planung.punkte.length < 2) return undefined;
    return planung.weg
      ? { linie: planung.weg.linie, weg: true }
      : { linie: planung.punkte.map((p): Punkt => [p.lon, p.lat]), weg: false };
  }, [wanderung, begleiter, plant, planung.weg, planung.punkte]);

  /** Alles, was man nachweislich gegangen ist: Aufnahmen und abgehakte Wanderungen */
  const gegangen = useMemo(() => {
    const abgehakt = Object.values(liste.werte).filter((v) => v.wanderung && v.erledigt);
    const alle = [
      ...Object.values(touren.werte).filter((t) => t.aufnahme).map((t) => t.w),
      ...abgehakt.flatMap((v) => findeTour(v.wanderung!.id) ?? []),
    ];
    return [...new Map(alle.map((w) => [w.id, w])).values()];
  }, [liste.werte, touren.werte, routen]);
  /** Abgehakte Wanderungen im anderen Land, hier kennt Maply nur ihre Eckdaten. */
  const fremde = Object.values(liste.werte).flatMap(({ wanderung: w, erledigt }) =>
    w && erledigt && routen && !findeTour(w.id) ? { kantone: [], ...w } : [],
  );
  const militaerAn = arten.some((a) => MILITAER.includes(a));
  const spielstand = useMemo(
    () =>
      (imSpiel || standOffen) && bereit
        ? berechne(gegangen, besuche, alle.filter((o) => !NEBENBEI.includes(o.art)), militaerAn)
        : undefined,
    [imSpiel || standOffen, bereit, gegangen, besuche, alle, militaerAn],
  );
  const spielzug = useMemo(() => {
    if (!imSpiel || !spielstand) return undefined;
    const { gesammelt, wege } = spielstand;
    // Wo man war, bleibt sichtbar, egal was gefiltert ist. So hält es auch die normale Karte.
    const besucht = Object.values(besuche).flatMap(({ ort }) => (gesammelt.has(ort.id) ? ort : []));
    return { orte: [...besucht, ...(verlauf ? [] : orte.filter((o) => !besuche[o.id]))], gesammelt, wege };
  }, [imSpiel, spielstand, orte, besuche, verlauf]);

  // Im Taschenmodus sieht niemand die Karte, dann braucht sie auch keinen Strom.
  const hier = aufnahme.live?.linie.at(-1);
  const spur = useRef<{ linie?: Punkt[]; hier?: Punkt }>({});
  if (!tasche) spur.current.linie = aufnahme.live?.linie;
  useEffect(() => {
    if (!aufnahme.laeuft) spur.current.hier = undefined;
    if (!bereiteKarte || tasche || !aufnahme.laeuft || !hier) return;
    folge(bereiteKarte, spur.current.hier, hier);
    spur.current.hier = hier;
  }, [bereiteKarte, tasche, aufnahme.laeuft, aufnahme.live]);

  /** Der Verlauf hat die Karte für sich, solange nichts über ihm liegt. */
  const zeigtVerlauf = Boolean(verlauf && !ort && !halt && !wanderung && !aufnahmeOffen && !standOffen);
  // 1683 fuhr noch keine U-Bahn.
  const kartenebenen = useMemo(
    () => (zeigtVerlauf ? ebenen.filter((e) => e !== "ubahn" && e !== "bahnen") : ebenen),
    [zeigtVerlauf, ebenen],
  );
  /** Etwas liegt über der Übersicht */
  const detail = Boolean(ort || halt || wanderung || aufnahmeOffen || standOffen || verlauf);
  useEffect(() => setAnzahl(PRO_SEITE), [treffer]);
  useEffect(() => {
    // Klammern sind nötig: `scrollTo` gibt in neueren Browsern ein Promise zurück, das React aufrufen würde.
    inhalt.current?.scrollTo(0, detail ? 0 : rollstand.current);
    // Schliesst am Handy die Tastatur und führt Screenreader zum Ort.
    if (detail) inhalt.current?.querySelector<HTMLElement>("article:not([hidden] *)")?.focus({ preventScroll: true });
  }, [ort, halt, wanderung, aufnahmeOffen, standOffen, verlauf]);

  const zeigeKanton = (kurz?: string) => {
    const flaeche = kantone.find((k) => k.properties.kurz === kurz);
    if (flaeche) zeigeRahmen(karte.current, rahmenKanton(flaeche));
  };
  // Der gespeicherte Kanton, sobald Karte und Grenzen da sind
  useEffect(() => {
    if (bereiteKarte && kantone.length) zeigeKanton(kanton);
  }, [bereiteKarte, kantone]);

  useEbene(Boolean(verlauf), () => setVerlauf(undefined));
  useEbene(Boolean(wanderung), () => setWanderung(undefined));
  useEbene(aufnahmeOffen, () => setAufnahmeOffen(false));
  useEbene(standOffen, () => setStandOffen(false));
  useEbene(Boolean(halt), () => setHalt(undefined));
  useEbene(Boolean(ort), () => setOrt(undefined));
  const schliesse = () => {
    setHalt(undefined);
    setOrt(undefined);
    setWanderung(undefined);
    setAufnahmeOffen(false);
    setStandOffen(false);
    setVerlauf(undefined);
  };
  const waehleReiter = (r: Reiter) => {
    rollstand.current = 0;
    if (!detail) inhalt.current?.scrollTo(0, 0);
    schliesse();
    setReiter(r);
    setOffen(true);
  };
  const setzeKanton = (kurz?: string) => {
    aendere({ kanton: kurz, km: 0 });
    setMeldung("");
    if (kurz) zeigeKanton(kurz);
    else zeigeRahmen(karte.current, HIER.rahmen);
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
    if (hier && !liegtIn(HIER.rahmen, hier))
      setMeldung("Dein Standort liegt ausserhalb dieser Karte. Wechsle oben das Land oder nimm die Kartenmitte.");
    else if (hier) setzeUmkreis(km || 10, hier);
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
  /** Liegt etwas ganz im anderen Land, lädt Maply dort neu und öffnet es. */
  const anderswo = (kantone: (string | undefined)[], v: Vorhaben) => {
    const laender = kantone.flatMap((k) => landVon(k) ?? []);
    if (!laender.length || laender.includes(LAND)) return false;
    wechsle(laender[0], v);
    return true;
  };
  /** Führt etwas aus dem gewählten Kanton hinaus, gilt wieder das ganze Land. Sonst bliebe es blass. */
  const verlasse = (kantone: (string | undefined)[]) => {
    if (kanton && kantone.some((k) => k !== kanton)) aendere({ kanton: undefined });
  };
  const merkeRollstand = () => {
    if (!detail) rollstand.current = inhalt.current?.scrollTop ?? 0;
  };
  const oeffneWanderung = (w: Wanderung) => {
    if (anderswo(w.kantone, vorhabenWanderung(w, titel(w)))) return;
    merkeRollstand();
    if (kanton && !w.kantone.includes(kanton)) verlasse(w.kantone);
    setHalt(undefined);
    setOrt(undefined);
    setStelle(undefined);
    setAufnahmeOffen(false);
    setStandOffen(false);
    setWanderung(w);
    setOffen(true);
    zeigeRahmen(karte.current, rahmenLinie(linieVon(w)));
  };
  const zeigeAnteil = (linie: Punkt[] | undefined, anteil?: number) =>
    setzeZeiger(karte.current, linie && anteil !== undefined ? stelleAuf(linie, anteil) : undefined);
  const oeffneTour = ({ w }: Tour) => oeffneWanderung(w);
  const aendereTour = (t: Tour) => {
    if (planung.punkte.length && planung.id !== t.w.id && !confirm("Deine angefangene Route wird ersetzt. Weiter?")) return;
    planung.oeffne(t);
    waehleReiter("planen");
  };
  const loescheTour = ({ w }: Tour) => {
    if (!confirm(`«${titel(w)}» löschen? Die Tour verschwindet auch von der Merkliste.`)) return;
    touren.setze(w.id);
    vergissKarte(w.id).catch((e) => console.error("Kartenspeicher", e));
    if (liste.werte[`tour:${w.id}`]) liste.setze(`tour:${w.id}`);
    setWanderung(undefined);
  };
  const oeffneAufnahme = () => {
    merkeRollstand();
    setHalt(undefined);
    setOrt(undefined);
    setStandOffen(false);
    setAufnahmeOffen(true);
    setOffen(true);
  };
  const oeffneStand = () => {
    merkeRollstand();
    setHalt(undefined);
    setOrt(undefined);
    setAufnahmeOffen(false);
    setStandOffen(true);
    setOffen(true);
  };
  const oeffneVerlauf = (v: Eintrag) => {
    merkeRollstand();
    schliesse();
    setStelle(undefined);
    setVerlauf(v);
    setOffen(true);
  };
  const schalteSpiel = () => {
    setSpielFehler(false);
    setImSpiel(!imSpiel);
  };
  const speichereAufnahme = async (name: string) => {
    const { akku, akkuEnde } = aufnahme.lauf ?? {};
    const verbrauch = akku && akkuEnde && akku > akkuEnde ? akku - akkuEnde : undefined;
    const tour = await werteAus(aufnahme.punkte(), { name, akku: verbrauch });
    const { w } = tour;
    touren.setze(w.id, tour);
    // Erst wenn die Tour sicher liegt, dürfen die rohen Punkte weg.
    if (!lies("maply.touren")[w.id]) throw new Lesefehler("Der Speicher dieses Browsers ist voll. Lösche Touren, die du nicht mehr brauchst.");
    const erledigt = new Date(tour.aufnahme.beginn).toLocaleDateString("sv");
    liste.setze(`tour:${w.id}`, { ...vorhabenWanderung(w, titel(w)), erledigt });
    await aufnahme.verwerfe();
    oeffneWanderung(w);
  };
  const oeffneTasche = async () => {
    // Zuerst das Vollbild, sonst legt es sich über den schwarzen Bildschirm.
    await document.documentElement.requestFullscreen?.().catch(() => {});
    setTasche(true);
  };
  const plane = (p: Wegpunkt) => {
    waehleReiter("planen");
    planung.dazu(p);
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
      const w = findeTour(v.wanderung.id);
      const land = v.wanderung.id.startsWith("osm") ? "at" : "ch";
      if (w) oeffneWanderung(w);
      else if (routen && land !== LAND) wechsle(land, v);
    } else if (v.idee) {
      const { reise, tage } = v.idee;
      if (anderswo(tage.flat().map((o) => o.kanton), v)) return;
      macheBekannt(tage.flat());
      verlasse(tage.flat().map((o) => o.kanton));
      ausflug.merke(reise, tage);
      ausflug.setAktiv(reise);
      waehleReiter("entdecken");
      zeigeRahmen(karte.current, rahmenUm(tage.flat()), 15);
    }
  };
  // Nach dem Wechsel des Landes
  const angekommen = Boolean(bereiteKarte && bereit && wanderungen);
  useEffect(() => {
    const v = angekommen && gepaeck<Vorhaben>();
    if (v) oeffneVorhaben(v);
  }, [angekommen]);
  const oeffne = (o: Ort, hinfliegen = true) => {
    if (anderswo([o.kanton], vorhabenOrt(o, false))) return;
    merkeRollstand();
    verlasse([o.kanton]);
    setOrt(o);
    setStelle(undefined);
    setOffen(true);
    if (hinfliegen || !istBreit()) zeigePunkt(karte.current, o);
  };
  const oeffneHalt = (h: Halt, hinfliegen = true) => {
    merkeRollstand();
    schliesse();
    setStelle(undefined);
    setHalt(h);
    setOffen(true);
    if (hinfliegen || !istBreit()) zeigePunkt(karte.current, h);
  };
  const nimmStelle = (s: Stelle) => {
    if (plant) {
      setOrt(undefined);
      // «Göschenen (UR) - Göschenen» ist als Name eines Punkts zu lang.
      planung.dazu({ name: s.name.replace(/ \([A-Z]{2}\)( - .*)?$/, ""), lon: s.lon, lat: s.lat });
      return zeigeRahmen(karte.current, rahmenUm([...planung.punkte, s]), 15);
    }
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
    <label key={art} className="chip">
      <input type="checkbox" checked={arten.includes(art)} onChange={() => schalte(art)} />
      <img src={SYMBOL[art]} alt="" width="24" height="24" />
      <span>{ARTEN[art].name}</span>
    </label>
  );
  const eigene = wanderung && touren.werte[wanderung.id];
  const stand = daten.orte !== "fehler" && daten.orte?.stand;
  const gebiet = (
    <Gebiet
      auswahl={auswahl}
      meldung={meldung}
      onWahl={() => setWahlOffen(true)}
      onUmkreis={(k) => setzeUmkreis(k, mitte ?? kartenmitte())}
      onStandort={zuMir}
      onKartenmitte={() => setzeUmkreis(km || 10, kartenmitte())}
    />
  );

  return (
    <div className={dunkel ? "app dunkel" : "app"}>
      <div className="kartenfeld">
        <Karte
          orte={zeigtVerlauf ? KEINE : orte}
          gewaehlt={ort ?? halt ?? stelle}
          umkreis={zeigtVerlauf ? undefined : umkreis}
          grundkarte={grundkarte}
          ebenen={kartenebenen}
          kantone={zeigtVerlauf ? KEINE_KANTONE : kantone}
          kanton={kanton}
          routen={zeigtVerlauf ? KEINE_ROUTEN : aufKarte}
          routenUeberall={reiter === "wandern"}
          tour={tourlinie}
          spur={spur.current.linie}
          plan={
            plant
              ? {
                  punkte: planung.punkte,
                  onDazu: (p, aufRoute) => {
                    setOrt(undefined);
                    planung.dazu(p, aufRoute);
                  },
                  onVersetze: planung.versetze,
                }
              : undefined
          }
          ausflug={zeigtVerlauf ? undefined : gezeigteIdee}
          fusswege={fusswege}
          besuche={besuche}
          spiel={spielzug}
          onSpielFehler={() => {
            setImSpiel(false);
            setSpielFehler(true);
          }}
          onWaehle={(o) => oeffne(o, false)}
          onWanderung={(id) => {
            const w = routen?.find((w) => w.id === id);
            if (w) oeffneWanderung(w);
          }}
          onHalt={(h) => oeffneHalt(h, false)}
          onKanton={(kurz) => {
            if (kurz === kanton) return;
            rollstand.current = 0;
            schliesse();
            setOffen(true);
            setzeKanton(kurz);
            if (reiter === "entdecken" && !warDa(kurz)) setAuftritt(kurz);
          }}
          onBereit={(k) => {
            karte.current = k;
            setBereiteKarte(k);
            if (umkreis) zeigeRahmen(k, umkreisRahmen(umkreis.mitte, umkreis.km));
          }}
        />

        <div className="kartenknoepfe">
          <Aufnahmeknopf a={aufnahme} onClick={oeffneAufnahme} />
          <button type="button" className="kartenknopf" aria-pressed={imSpiel} disabled={!bereit} onClick={schalteSpiel}>
            <Zeichen name="spiel" gross={18} />
            Spiel-Karte
          </button>
          {imSpiel && (
            <button type="button" className="kartenknopf" onClick={oeffneStand}>
              {spielstand ? kurzstand(spielstand) : "Spielstand"}
            </button>
          )}
          {spielFehler && (
            <p role="alert" className="kartenknopf">
              Die Spiel-Karte liess sich nicht laden. Prüf deine Verbindung.
            </p>
          )}
        </div>
        <Kartenecke />

        <details className="ebenen">
          <summary>
            <Zeichen name="ebenen" gross={18} />
            Ebenen
          </summary>
          <fieldset>
            <legend>Karte</legend>
            {(Object.keys(GRUNDKARTEN) as Grundkarte[]).map((id) => (
              <label key={id}>
                <input type="radio" name="karte" checked={!imSpiel && grundkarte === id}
                  onChange={() => {
                    setImSpiel(false);
                    aendere({ grundkarte: id });
                  }}
                />
                {GRUNDKARTEN[id]!.name}
              </label>
            ))}
          </fieldset>
          {GRUPPEN.map(({ gruppe, ebenen: ids }) => (
            <fieldset key={gruppe}>
              <legend>{gruppe}</legend>
              {ids.map((id: Ebene) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={ebenen.includes(id)}
                    onChange={() =>
                      aendere({ ebenen: ebenen.includes(id) ? ebenen.filter((e) => e !== id) : [...ebenen, id] })
                    }
                  />
                  <span>
                    {EBENEN[id]!.name}
                    {EBENEN[id]!.hinweis && <small>{EBENEN[id]!.hinweis}</small>}
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </details>
      </div>
      {tasche && aufnahme.laeuft && <Taschenmodus a={aufnahme} onZu={() => setTasche(false)} />}

      <div className={offen ? "leiste" : "leiste zu"}>
        <header className="kopf">
          <h1>Maply</h1>
          <select className="land" aria-label="Land" value={LAND} onChange={(e) => wechsle(e.target.value as Land)}>
            {(Object.keys(LAENDER) as Land[]).map((l) => (
              <option key={l} value={l}>
                {LAENDER[l].name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="rund"
            aria-label={dunkel ? "Helles Design" : "Dunkles Design"}
            title={dunkel ? "Helles Design" : "Dunkles Design"}
            onClick={() => aendere({ thema: naechstes })}
          >
            <Zeichen name={dunkel ? "sonne" : "mond"} />
          </button>
          <button
            type="button"
            className="rund klappe"
            aria-expanded={offen}
            aria-label={offen ? "Karte gross zeigen" : "Liste zeigen"}
            title={offen ? "Karte gross zeigen" : "Liste zeigen"}
            onClick={() => setOffen(!offen)}
          >
            <Zeichen name="auf" />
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
              <Zeichen name={r} />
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
              wohin={halt ? "zur Station" : wanderung ? "zur Tour" : verlauf ? "zum Verlauf" : aufnahmeOffen || standOffen ? "" : undefined}
              onBesuch={() => schalteBesuch(ort)}
              onZurueck={() => setOrt(undefined)}
              onUmgebung={() => {
                waehleReiter("entdecken");
                setzeUmkreis(km || (ort.kanton === "Wien" ? 1 : 5), { name: ort.name ?? ort.typ, lon: ort.lon, lat: ort.lat });
              }}
              onRoute={() => plane({ name: ort.name ?? ort.typ, lon: ort.lon, lat: ort.lat })}
              onVerlauf={oeffneVerlauf}
              onHalt={oeffneHalt}
            />
          )}
          {halt && !ort && (
            <Haltestellenkarte
              key={halt.name}
              halt={halt}
              orte={sichtbar.filter((o) => !NEBENBEI.includes(o.art))}
              onOrt={oeffne}
              onZurueck={() => setHalt(undefined)}
              onUmgebung={() => {
                waehleReiter("entdecken");
                setzeUmkreis(km || 1, halt);
              }}
              onRoute={() => plane(halt)}
            />
          )}
          {aufnahmeOffen && (
            <div hidden={Boolean(ort)}>
              <Aufnahmeblatt
                a={aufnahme}
                tour={begleiter}
                bereit={kernStand === "bereit"}
                onZurueck={() => setAufnahmeOffen(false)}
                onTasche={oeffneTasche}
                onSpeichere={speichereAufnahme}
              />
            </div>
          )}
          {standOffen && (
            <div hidden={Boolean(ort)}>
              <Spielstand
                stand={spielstand}
                imSpiel={imSpiel}
                onSpiel={schalteSpiel}
                onKanton={setzeKanton}
                onZurueck={() => setStandOffen(false)}
              />
            </div>
          )}
          {wanderung && (
            <div hidden={Boolean(ort) || aufnahmeOffen || standOffen}>
              <Tourenseite
                key={wanderung.id}
                onAendern={eigene?.punkte && (() => aendereTour(eigene))}
                onLoeschen={eigene && (() => loescheTour(eigene))}
                w={wanderung}
                aufnahme={eigene?.aufnahme}
                grundkarte={grundkarte}
                onAufnehmen={oeffneAufnahme}
                alle={routen ?? []}
                orte={sichtbar}
                kernBereit={kernStand === "bereit"}
                liste={liste}
                wohin={verlauf ? "zum Verlauf" : undefined}
                onZurueck={() => setWanderung(undefined)}
                onOrt={oeffne}
                onWanderung={oeffneWanderung}
                onRoute={zeigeRoute}
                onZeiger={(anteil) => zeigeAnteil(linieVon(wanderung), anteil)}
              />
            </div>
          )}
          {verlauf && (
            <div hidden={!zeigtVerlauf}>
              <Verlaufsseite
                key={verlauf.id}
                eintrag={verlauf}
                karte={bereiteKarte}
                routen={wanderungen}
                aktiv={zeigtVerlauf}
                onRouten={ladeRouten}
                onWanderung={oeffneWanderung}
                onZurueck={() => setVerlauf(undefined)}
              />
            </div>
          )}
          {/* Bleibt im Hintergrund bestehen, damit nach «Zurück» alles noch offen und geladen ist. */}
          <div className="blatt" hidden={detail}>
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
                  Routen: {LAND === "at" ? "OpenStreetMap, Höhen: Mapterhorn" : "Wanderland Schweiz (ASTRA)"}. Prüfe vor dem Start Wetter, Schnee und Sperrungen.
                </p>
              </>
            )}
            {reiter === "planen" && (
              <Planen
                planung={planung}
                touren={touren}
                bereit={kernStand === "bereit"}
                onTour={oeffneTour}
                onZeiger={(anteil) => zeigeAnteil(planung.weg?.linie, anteil)}
              />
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
                <button type="button" className="knopf" onClick={oeffneStand}>
                  Spielstand und Medaillen
                </button>
                <MeineOrte
                  besuche={besuche}
                  touren={[...gegangen, ...fremde]}
                  onOrt={oeffne}
                  onZeige={(besuchte) => zeigeRahmen(karte.current, rahmenUm(besuchte), 13)}
                />
                <Kontobereich konto={konto} />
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
                <Hoehepunkte
                  key={kanton}
                  kanton={kanton}
                  orte={alle}
                  onOrt={oeffne}
                  onAuftritt={() => setAuftritt(kanton)}
                  onZu={() => setzeKanton()}
                />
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
                  <h3>Schlachten und Feldzüge zum Abspielen</h3>
                  <ul className="liste">
                    {VERLAEUFE.map((v) => (
                      <li key={v.id}>
                        <button type="button" onClick={() => oeffneVerlauf(v)}>
                          <img src={SYMBOL.schlacht} alt="" width="26" height="26" />
                          <span>
                            {v.titel}
                            <small>
                              {v.jahr}, {v.ort}
                            </small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
                <label className="schalter-zeile">
                  <input type="checkbox" role="switch" checked={nurText} onChange={() => aendere({ nurText: !nurText })} />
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
      {wahlOffen && (
        <Kantonswahl
          flaechen={kantone}
          gewaehlt={kanton}
          onZu={() => setWahlOffen(false)}
          onWaehle={(kurz) => {
            setWahlOffen(false);
            setzeKanton(kurz);
            if (reiter === "entdecken") setAuftritt(kurz);
          }}
        />
      )}
      {auftritt && (
        <Auftritt
          key={auftritt}
          kanton={auftritt}
          flaeche={kantone.find((k) => k.properties.kurz === auftritt)}
          orte={daten.orte && daten.orte !== "fehler" ? daten.orte.orte : KEINE}
          routen={routen ?? KEINE_ROUTEN}
          onZu={() => setAuftritt(undefined)}
          onOrt={(o) => {
            setAuftritt(undefined);
            oeffne(o);
          }}
        />
      )}
    </div>
  );
}
