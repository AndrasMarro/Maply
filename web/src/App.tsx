import type { Map as MapLibre } from "maplibre-gl";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type Reise, useAusflug, useFusswege, zieheIdee } from "./ausflug";
import { Ausflugsideen } from "./Ausflugsideen";
import { Auftritt, warDa } from "./Auftritt";
import { Aufnahmeblatt, Aufnahmeknopf, Taschenmodus } from "./Aufnahmeblatt";
import { useAufnahme } from "./aufnahme";
import { type Mitte, useAuswahl } from "./auswahl";
import { type Besuche, useBesucht } from "./besucht";
import { distances } from "./core/core";
import { GRUNDKARTEN } from "./ebenen";
import type { Festung } from "./festungen";
import { Festungsliste } from "./Festungsliste";
import { Haltestellenkarte } from "./Haltestellenkarte";
import { Gebietskopf } from "./Gebietskopf";
import { HeutePasst } from "./HeutePasst";
import { Hoehepunkte } from "./Hoehepunkte";
import { jetzt } from "./jahreszeit";
import { ALLE, type KantonFlaeche, kantonName, ladeKantone, landVon } from "./kantone";
import { Kantonswahl, Umriss } from "./Kantonswahl";
import {
  blickpunkt,
  folge,
  istBreit,
  Karte,
  rahmenKanton,
  rahmenLinie,
  rahmenUm,
  setzeZeiger,
  sichtbareLaender,
  umkreisRahmen,
  zeigePunkt,
  zeigeRahmen,
} from "./Karte";
import { Kartenecke } from "./Kartenecke";
import { Kartenmenue } from "./Kartenmenue";
import { vergissKarte } from "./kartenspeicher";
import { kern } from "./kern";
import { useKonto, ZURUECK } from "./konto";
import { Kontobereich } from "./Kontobereich";
import type { Punkt } from "./laden";
import { ALLE_LAENDER, HIER, LAENDER, LAND, type Land, landBei, stelleUm } from "./land";
import { stelleAuf } from "./linie";
import { MeineOrte } from "./MeineOrte";
import { MeineTouren } from "./MeineTouren";
import { Vorhabenliste } from "./Vorhabenliste";
import { useMerkliste, type Vorhaben, vorhabenWanderung } from "./merkliste";
import type { Halt } from "./netz";
import {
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
import { Rundweg } from "./Rundweg";
import { kurzstand, Spielstand } from "./Spielstand";
import { berechne } from "./spielrechnung";
import { useEbene } from "./stapel";
import { type Stelle, Suche } from "./Suche";
import { useThema } from "./thema";
import { Tourenseite } from "./Tourenseite";
import { Tourenliste } from "./Tourenliste";
import { ausLink, Lesefehler, type Tour, useTouren, type Wegpunkt, werteAus } from "./touren";
import { Unterteilung } from "./Unterteilung";
import { Verlaufsseite } from "./Verlaufsseite";
import { type Eintrag, VERLAEUFE } from "./verlauf";
import { ladeWanderungen, linieVon, OHNE_FILTER, suche, titel, type Wanderung } from "./wanderungen";
import { Zeichen, type Zeichenname } from "./Zeichen";

type Treffer = { ort: Ort; meter?: number };
type Ladung = `${Land}/${Datei}`;

const REITER = { entdecken: "Entdecken", wandern: "Wandern", planen: "Planen", gespeichert: "Gespeichert" } as const satisfies Partial<
  Record<Zeichenname, string>
>;
type Reiter = keyof typeof REITER;

const PRO_SEITE = 40;
const KEINE: Ort[] = [];
const KEINE_ROUTEN: Wanderung[] = [];
const KEINE_EBENEN: never[] = [];
/** So ist «Entdecken» unterteilt. Höhepunkte gibt es nur in einem Kanton oder Bundesland, die Liste der Orte nur im Umkreis. */
const TEILE = { hoehepunkte: "Höhepunkte", orte: "Orte", ideen: "Ideen", geschichte: "Geschichte" };
type Teil = keyof typeof TEILE;
const ABLAGEN = { merkliste: "Merkliste", touren: "Touren", besucht: "Besucht" };
/** Diese Umrisse laden dazu ein, einen Kanton oder ein Bundesland auszusuchen. */
const EINLADUNG: Record<Land, string[]> = { ch: ["VS", "BE", "GR"], at: ["Tir", "Sbg", "Wien"], li: ["FL"] };
const KEINE_BESUCHE: Besuche = {};
const KEINE_KANTONE: KantonFlaeche[] = [];
/** Kein Ziel für einen Ausflug */
const NEBENBEI: Art[] = ["wasser", "wirtschaft", "unterkunft"];

export function App() {
  const [auswahl, aendere] = useAuswahl();
  const { arten, km, mitte, kanton, grundkarte, ebenen, thema } = auswahl;
  const { dunkel, naechstes } = useThema(thema);
  const { besuche, schalte: schalteBesuch, ungesichert } = useBesucht();
  const liste = useMerkliste();
  const touren = useTouren();
  const konto = useKonto();
  // Haken reagieren sofort, Liste und Karte folgen. Bei 30 000 Orten hängt sonst ein langsames Handy.
  const filter = useDeferredValue(auswahl);
  /** Das Land, in dem man sich umschaut. Es folgt der Karte. */
  const [land, setLand] = useState(LAND);
  /** Von diesen Ländern sind Orte und Wanderungen da. Das andere kommt dazu, sobald man es braucht. */
  const [laender, setLaender] = useState<Land[]>([LAND]);
  const [daten, setDaten] = useState<Partial<Record<Ladung, Daten | "fehler">>>({});
  const [kernStand, setKernStand] = useState<"laedt" | "bereit" | "fehler">("laedt");
  const [kantone, setKantone] = useState<KantonFlaeche[]>([]);
  const [wanderungen, setWanderungen] = useState<Partial<Record<Land, Wanderung[] | "fehler">>>({});
  /** Eine Wanderung aus dem anderen Land, die aufgeht, sobald dessen Wanderungen geladen sind */
  const [wartend, setWartend] = useState<Vorhaben>();
  const [tourFilter, setTourFilter] = useState(OHNE_FILTER);
  const [saison, setSaison] = useState(() => jetzt());
  const [reiter, setReiter] = useState<Reiter>(ZURUECK ? "gespeichert" : "entdecken");
  const [ort, setOrt] = useState<Ort>();
  const [halt, setHalt] = useState<Halt>();
  const [wanderung, setWanderung] = useState<Wanderung>();
  /** Von diesem Ort aus wurde die Wanderung geöffnet, «Zurück» führt wieder hin. */
  const [herkunft, setHerkunft] = useState<Ort>();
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
  const [gewaehlterTeil, setGewaehlterTeil] = useState<Teil>("hoehepunkte");
  const [ablage, setAblage] = useState<keyof typeof ABLAGEN>("merkliste");
  /** Neben einer offenen Wanderung zeigt die Karte sonst nichts. */
  const [nurWeg, setNurWeg] = useState(true);
  /** Was an der offenen Wanderung liegt, solange die Seite es gerade aufzählt */
  const [amWeg, setAmWeg] = useState<Ort[]>();
  /** Was im Link hinter dem # steht, bis es geöffnet ist */
  const [link, setLink] = useState(location.hash);
  const [geteilt, setGeteilt] = useState<Tour>();
  const [hinweis, setHinweis] = useState("");
  const planung = usePlanung(kernStand === "bereit");
  const aufnahme = useAufnahme(kernStand === "bereit");
  const karte = useRef<MapLibre>(undefined);
  /** Nach einem Verlust der Grafik bleibt die neue Karte dort, wo die alte war. */
  const warVerloren = useRef(false);
  const inhalt = useRef<HTMLDivElement>(null);
  /** So weit war die Übersicht gescrollt, bevor sich ein Ort oder eine Wanderung öffnete */
  const rollstand = useRef(0);

  const brauche = (l: Land) => setLaender((alt) => (alt.includes(l) ? alt : [...alt, l]));
  const setzeLand = (l: Land) => {
    stelleUm(l);
    setLand(l);
    brauche(l);
  };
  const ladeRouten = (l: Land) =>
    ladeWanderungen(l).then(
      (w) => setWanderungen((alt) => ({ ...alt, [l]: w })),
      (e) => {
        console.error("Wanderungen", e);
        setWanderungen((alt) => ({ ...alt, [l]: "fehler" }));
      },
    );
  useEffect(() => {
    laender.forEach(ladeRouten);
  }, [laender]);
  useEffect(() => {
    // Die Grenzen aller Länder gehören zur Karte.
    Promise.all(ALLE_LAENDER.map(ladeKantone)).then((k) => setKantone(k.flat()), (e) => console.error("Kantone", e));
  }, []);

  useEffect(() => {
    kern.then(
      () => setKernStand("bereit"),
      () => setKernStand("fehler"),
    );
  }, []);

  // `orte` braucht die Suche immer, den Rest erst, wenn eine Art daraus an ist.
  const dateien = [...new Set<Datei>(["orte", ...arten.map((a) => ARTEN[a].datei)])].sort().join();
  const ladungen = laender.flatMap((l) => (dateien.split(",") as Datei[]).map((d): Ladung => `${l}/${d}`));
  const lade = (ladung: Ladung) => {
    const [l, datei] = ladung.split("/") as [Land, Datei];
    return ladeOrte(l, datei).then(
      (d) => setDaten((alt) => ({ ...alt, [ladung]: d })),
      (e) => {
        console.error("Orte", e);
        setDaten((alt) => ({ ...alt, [ladung]: "fehler" }));
      },
    );
  };
  useEffect(() => {
    ladungen.forEach(lade);
  }, [ladungen.join()]);
  const fehlend = ladungen.filter((l) => daten[l] === "fehler");

  const ortsdaten = daten[`${land}/orte`];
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

  const hiesige = wanderungen[land];
  const routen = Array.isArray(hiesige) ? hiesige : undefined;
  /** Aus allen Ländern, soweit geladen */
  const alleRouten = useMemo(() => Object.values(wanderungen).flatMap((w) => (w === "fehler" ? [] : w)), [wanderungen]);
  const funde = useMemo(
    () => suche(routen ?? [], tourFilter, saison, { kanton, umkreis: kernStand === "bereit" ? umkreis : undefined }),
    [routen, tourFilter, saison, kanton, umkreis, kernStand],
  );
  const aufKarte = useMemo(
    () => (reiter === "wandern" ? funde.map((f) => f.w) : alleRouten),
    [reiter, funde, alleRouten],
  );
  const verzeichnis = useMemo(() => {
    const alle = new Map<string, { route: string; anzahl: number; etappen: boolean }>();
    for (const { route, etappe } of alleRouten) {
      const bisher = alle.get(route);
      // «Panoramaweg» heissen in Österreich viele Wege, die nichts miteinander zu tun haben.
      alle.set(route, { route, anzahl: (bisher?.anzahl ?? 0) + 1, etappen: Boolean(etappe || bisher?.etappen) });
    }
    return [...alle.values()];
  }, [alleRouten]);

  const bereit = kernStand === "bereit" && Boolean(ortsdaten) && ortsdaten !== "fehler";
  const ausflug = useAusflug(bereit);
  const idee = useMemo(
    () => ausflug.aktiv && ausflug.idee(ausflug.aktiv),
    [ausflug.aktiv, ausflug.stand, bereit, alle],
  );
  const fusswege = useFusswege(idee);
  const gezeigteIdee = reiter === "entdecken" && !wanderung ? idee : undefined;
  const plant = reiter === "planen" && !wanderung && !verlauf;
  const findeTour = (id?: string) => (id ? (touren.werte[id]?.w ?? alleRouten.find((w) => w.id === id)) : undefined);
  /** Die Tour, der man bei der Aufnahme folgt */
  const begleiter = aufnahme.lauf ? findeTour(aufnahme.lauf.tour) : wanderung;
  const tourlinie = useMemo(() => {
    if (wanderung) return { linie: linieVon(wanderung), weg: true, enden: true };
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
  }, [liste.werte, touren.werte, alleRouten]);
  /** Abgehakte Wanderungen im anderen Land. Solange es nicht geladen ist, kennt Maply nur ihre Eckdaten. */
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
  const fokus = Boolean(wanderung) && nurWeg;
  const spielzug = useMemo(() => {
    if (!imSpiel || !spielstand) return undefined;
    const { gesammelt, wege } = spielstand;
    if (fokus) return { orte: amWeg ?? KEINE, gesammelt, wege };
    // Wo man war, bleibt sichtbar, egal was gefiltert ist. So hält es auch die normale Karte.
    const besucht = Object.values(besuche).flatMap(({ ort }) => (gesammelt.has(ort.id) ? ort : []));
    return { orte: [...besucht, ...(verlauf ? [] : orte.filter((o) => !besuche[o.id]))], gesammelt, wege };
  }, [imSpiel, spielstand, orte, besuche, verlauf, fokus, amWeg]);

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
  // 1683 fuhr noch keine U-Bahn, und Wanderwege und Sperrungen von heute stören die Schlachtkarte.
  const kartenebenen = zeigtVerlauf || fokus ? KEINE_EBENEN : ebenen;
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
    if (bereiteKarte && kantone.length && !warVerloren.current) zeigeKanton(kanton);
  }, [bereiteKarte, kantone]);

  useEbene(Boolean(verlauf), () => setVerlauf(undefined));
  const schliesseWanderung = () => {
    setWanderung(undefined);
    setOrt(herkunft);
  };
  useEbene(Boolean(wanderung), schliesseWanderung);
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
    if (kurz) setGewaehlterTeil("hoehepunkte");
    const l = landVon(kurz);
    if (l) setzeLand(l);
    aendere({ kanton: kurz, km: 0 });
    setMeldung("");
    if (kurz) zeigeKanton(kurz);
    else zeigeRahmen(karte.current, HIER.rahmen);
  };
  /** Beim ersten Mal stellt sich das Gebiet vor. */
  const waehleGebiet = (kurz?: string) => {
    setzeKanton(kurz);
    if (kurz && reiter === "entdecken" && !warDa(kurz)) setAuftritt(kurz);
  };
  const waehleLand = (l: Land) => {
    setzeLand(l);
    // Liechtenstein besteht aus einer Region, da gibt es nichts auszuwählen.
    const regionen = Object.keys(ALLE[l]);
    if (regionen.length > 1) return setzeKanton();
    setWahlOffen(false);
    waehleGebiet(regionen[0]);
  };
  /** Kanton und Umkreis schliessen sich aus, sonst weiss niemand mehr, warum die Liste leer ist. */
  const setzeUmkreis = (neuKm: number, neuMitte: Mitte | undefined) => {
    aendere({ km: neuKm, mitte: neuMitte, ...(neuKm ? { kanton: undefined } : {}) });
    setMeldung("");
    if (neuKm && neuMitte) {
      setGewaehlterTeil("orte");
      zeigeRahmen(karte.current, umkreisRahmen(neuMitte, neuKm));
    }
  };
  const kartenmitte = (): Mitte | undefined => karte.current && { name: "die Kartenmitte", ...blickpunkt(karte.current) };
  /** Die Leiste folgt der Karte: Wer nach Österreich schiebt, bekommt dort Bundesländer, Ideen und Schlachten. */
  const folgeKarte = (k: MapLibre) => {
    sichtbareLaender(k).forEach(brauche);
    const ziel = landBei(blickpunkt(k));
    // Auf der Übersicht über alle Länder liegt die Mitte irgendwo, das heisst nichts.
    if (!ziel || ziel === land || k.getZoom() < k.getMinZoom() + 0.8) return;
    // Liechtenstein ist klein, beim Vorbeifahren soll die Leiste nicht umspringen.
    if (ziel === "li" && k.getZoom() < 10) return;
    setzeLand(ziel);
    if (landVon(kanton) !== ziel) aendere({ kanton: undefined });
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
  const zuMir = async (weite: number) => {
    setMeldung("Standort wird gesucht …");
    const hier = await standort();
    if (hier && !landBei(hier)) setMeldung("Dein Standort liegt ausserhalb der Karte. Nimm die Kartenmitte.");
    else if (hier) {
      setzeUmkreis(weite, hier);
      setWahlOffen(false);
    }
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
      (o) => !NEBENBEI.includes(o.art) && (reise === "nah" || (kanton ? o.kanton === kanton : landVon(o.kanton) === land)),
    );
    return zieheIdee(reise, auswahl, besuche, ausflug.stand.gesehen, saison, rundUm);
  };
  /** Führt etwas aus dem gewählten Kanton hinaus, gilt wieder das ganze Land, notfalls das andere. Sonst bliebe es blass. */
  const verlasse = (kantone: (string | undefined)[]) => {
    if (kanton && kantone.some((k) => k !== kanton)) aendere({ kanton: undefined });
    const dort = kantone.flatMap((k) => landVon(k) ?? []);
    if (dort.length && !dort.includes(land)) setzeLand(dort[0]);
  };
  const merkeRollstand = () => {
    if (!detail) rollstand.current = inhalt.current?.scrollTop ?? 0;
  };
  const oeffneWanderung = (w: Wanderung, her?: Ort) => {
    merkeRollstand();
    setHerkunft(her);
    verlasse(kanton && w.kantone.includes(kanton) ? [kanton] : w.kantone);
    setHalt(undefined);
    setOrt(undefined);
    setStelle(undefined);
    setAufnahmeOffen(false);
    setStandOffen(false);
    setWanderung(w);
    setNurWeg(true);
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
    const etappen = alleRouten.filter((w) => w.route === route);
    if (etappen.length === 1) return oeffneWanderung(etappen[0]);
    const l = landVon(etappen[0].kantone[0]);
    if (l) setzeLand(l);
    waehleReiter("wandern");
    verlasse(etappen.flatMap((w) => w.kantone));
    setTourFilter({ ...tourFilter, route });
    zeigeWanderungen(etappen);
  };
  const oeffneVorhaben = (v: Vorhaben) => {
    if (v.ort) return oeffne(v.ort);
    if (v.wanderung) {
      const w = findeTour(v.wanderung.id);
      if (w) return oeffneWanderung(w);
      setzeLand(landVon(v.wanderung.kantone?.[0]) ?? (v.wanderung.id.startsWith("osm") ? "at" : "ch"));
      setWartend(v);
    } else if (v.idee) {
      const { reise, tage } = v.idee;
      const l = landVon(tage.flat()[0].kanton);
      if (l) setzeLand(l);
      macheBekannt(tage.flat());
      verlasse(tage.flat().map((o) => o.kanton));
      ausflug.merke(reise, tage);
      ausflug.setAktiv(reise);
      waehleReiter("entdecken");
      zeigeRahmen(karte.current, rahmenUm(tage.flat()), 15);
    }
  };
  useEffect(() => {
    if (!wartend || !routen) return;
    setWartend(undefined);
    const w = findeTour(wartend.wanderung!.id);
    if (w) oeffneWanderung(w);
    else setHinweis("Diese Wanderung gibt es in Maply nicht mehr.");
  }, [wartend, routen]);
  useEffect(() => {
    const neu = () => setLink(location.hash);
    window.addEventListener("hashchange", neu);
    return () => window.removeEventListener("hashchange", neu);
  }, []);
  useEffect(() => {
    const was = new URLSearchParams(link.slice(1));
    const [tour, id] = [was.get("tour"), was.get("wanderung")];
    if (!bereiteKarte || kernStand !== "bereit" || (!tour && !id)) return;
    setLink("");
    history.replaceState(history.state, "", location.pathname + location.search);
    setHinweis("");
    if (id) return oeffneVorhaben({ name: "", saison: "immer", wanderung: { id, meter: 0, auf: 0, kantone: [was.get("kanton") ?? ""] } });
    ausLink(tour!).then((t) => {
      if (!t) return setHinweis("Dieser Link ist unvollständig. Bitte die andere Person, ihn nochmals zu schicken.");
      setGeteilt(t);
      oeffneWanderung(t.w);
    });
  }, [link, bereiteKarte, kernStand]);
  const oeffne = (o: Ort, hinfliegen = true) => {
    merkeRollstand();
    verlasse([o.kanton]);
    setOrt(o);
    setStelle(undefined);
    setOffen(true);
    if (hinfliegen || !istBreit()) zeigePunkt(karte.current, o);
  };
  const oeffneFestung = async ({ id, land: l }: Festung) => {
    try {
      const dateien = await Promise.all([ladeOrte(l, "orte"), ladeOrte(l, "militaer")]);
      const dort = dateien.flatMap((d) => d.orte).find((o) => o.id === id);
      if (dort) oeffne(dort);
    } catch (e) {
      console.error("Festung", e);
      setMeldung("Die Festung liess sich nicht laden. Prüf deine Verbindung und versuch es noch einmal.");
    }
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
    const dort = landBei(s);
    if (dort) setzeLand(dort);
    // Der gesuchte Ort wird gleich die Mitte für den Umkreis.
    const neu = { name: s.name, lon: s.lon, lat: s.lat };
    if (km) setzeUmkreis(km, neu);
    else {
      aendere({ mitte: neu, kanton: undefined });
      zeigeRahmen(karte.current, s.rahmen, 15);
    }
  };
  const eigene = wanderung && touren.werte[wanderung.id];
  const ausDemLink = wanderung && !eigene && geteilt?.w === wanderung ? geteilt : undefined;
  const stand = ortsdaten !== "fehler" && ortsdaten?.stand;
  const { hoehepunkte, orte: umliegende, ...immer } = TEILE;
  const teile: Partial<typeof TEILE> = { ...(kanton && { hoehepunkte }), ...(umkreis && { orte: umliegende }), ...immer };
  const teil = gewaehlterTeil in teile ? gewaehlterTeil : (Object.keys(teile)[0] as Teil);
  const gebietsname = kanton ? kantonName(kanton) : umkreis ? `${umkreis.km} km um ${umkreis.mitte.name.replace("deinen Standort", "dich")}` : HIER.ganz;
  const heim = reiter === "wandern" ? "zur Liste" : undefined;
  return (
    <div className={dunkel ? "app dunkel" : "app"}>
      <div className="kartenfeld">
        <Karte
          orte={zeigtVerlauf ? KEINE : fokus ? (amWeg ?? KEINE) : orte}
          gewaehlt={ort ?? halt ?? stelle}
          umkreis={zeigtVerlauf || fokus ? undefined : umkreis}
          grundkarte={grundkarte}
          ebenen={kartenebenen}
          mitNetz={laender.includes("at")}
          kantone={zeigtVerlauf || fokus ? KEINE_KANTONE : kantone}
          kanton={kanton}
          routen={zeigtVerlauf || fokus ? KEINE_ROUTEN : aufKarte}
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
          besuche={fokus ? KEINE_BESUCHE : besuche}
          spiel={zeigtVerlauf ? undefined : spielzug}
          onSpielFehler={() => {
            setImSpiel(false);
            setSpielFehler(true);
          }}
          onWaehle={(o) => oeffne(o, false)}
          onWanderung={(id) => {
            const w = alleRouten.find((w) => w.id === id);
            if (w) oeffneWanderung(w);
          }}
          onHalt={(h) => oeffneHalt(h, false)}
          onKanton={(kurz) => {
            if (kurz === kanton) return;
            rollstand.current = 0;
            schliesse();
            setOffen(true);
            waehleGebiet(kurz);
          }}
          onBereit={(k) => {
            karte.current = k;
            setBereiteKarte(k);
            sichtbareLaender(k).forEach(brauche);
            if (umkreis && !warVerloren.current) zeigeRahmen(k, umkreisRahmen(umkreis.mitte, umkreis.km));
          }}
          onVerloren={() => {
            warVerloren.current = true;
            karte.current = undefined;
            setBereiteKarte(undefined);
          }}
          onBewegt={folgeKarte}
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
          {wanderung && (
            <button type="button" className="kartenknopf" aria-pressed={nurWeg} onClick={() => setNurWeg(!nurWeg)}>
              <Zeichen name="wandern" gross={18} />
              Nur dieser Weg
            </button>
          )}
          {spielFehler && (
            <p role="alert" className="kartenknopf">
              Die Spiel-Karte liess sich nicht laden. Prüf deine Verbindung.
            </p>
          )}
        </div>
        <Kartenecke />

        <Kartenmenue
          auswahl={auswahl}
          imSpiel={imSpiel}
          onAendere={(teil) => {
            // Wer etwas einschaltet, will es sehen.
            setNurWeg(false);
            aendere(teil);
          }}
          onGrundkarte={(id) => {
            setImSpiel(false);
            aendere({ grundkarte: id });
            const { nur } = GRUNDKARTEN[land][id]!;
            if (!karte.current) return;
            const { lon, lat } = blickpunkt(karte.current);
            if (nur && !(lon > nur[0] && lat > nur[1] && lon < nur[2] && lat < nur[3])) zeigeRahmen(karte.current, nur);
          }}
        />
      </div>
      {tasche && aufnahme.laeuft && <Taschenmodus a={aufnahme} onZu={() => setTasche(false)} />}

      {/* Ist etwas offen, machen Suche und Reiter Platz. «Zurück» bringt sie wieder. */}
      <div className={!offen ? "leiste zu" : detail ? "leiste detail" : "leiste"}>
        <header className="kopf">
          <h1>Maply</h1>
          <div className="gebiet">
            <button type="button" aria-haspopup="dialog" aria-label={`Gebiet: ${gebietsname}, ändern`} onClick={() => setWahlOffen(true)}>
              <Zeichen name="karte" gross={18} />
              <span>{gebietsname}</span>
              {!kanton && !umkreis && <Zeichen name="auf" gross={16} />}
            </button>
            {(kanton || umkreis) && (
              <button type="button" title={HIER.ganz} aria-label={`Zurück: ${HIER.ganz}`} onClick={() => setzeKanton()}>
                <Zeichen name="zu" gross={16} />
              </button>
            )}
          </div>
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
            onVerlauf={oeffneVerlauf}
            onAnfang={() => ALLE_LAENDER.forEach(brauche)}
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

        {hinweis && (
          <p role="alert" className="warnung hinweis">
            {hinweis}{" "}
            <button type="button" className="textknopf" onClick={() => setHinweis("")}>
              Verstanden
            </button>
          </p>
        )}
        <div className="inhalt" ref={inhalt} hidden={!offen}>
          {ort && (
            <Ortskarte
              key={ort.id}
              ort={ort}
              liste={liste}
              routen={kernStand === "bereit" ? alleRouten : KEINE_ROUTEN}
              onWanderung={(w) => oeffneWanderung(w, ort)}
              meter={treffer.find((t) => t.ort === ort)?.meter}
              besuch={besuche[ort.id]}
              ungesichert={ungesichert}
              halt={(gezeigteIdee?.flat().findIndex((o) => o.id === ort.id) ?? -1) + 1}
              wohin={halt ? "zur Station" : wanderung ? "zur Tour" : verlauf ? "zum Verlauf" : aufnahmeOffen || standOffen ? "" : heim}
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
                eigene={eigene ?? ausDemLink}
                onSpeichern={ausDemLink && (() => touren.setze(ausDemLink.w.id, { ...ausDemLink, stand: Date.now() }))}
                grundkarte={grundkarte}
                onAufnehmen={oeffneAufnahme}
                alle={alleRouten}
                orte={sichtbar}
                kernBereit={kernStand === "bereit"}
                liste={liste}
                wohin={herkunft ? "zum Ort" : verlauf ? "zum Verlauf" : heim}
                onAmWeg={setAmWeg}
                onZurueck={schliesseWanderung}
                onOrt={oeffne}
                onWanderung={(w) => oeffneWanderung(w)}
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
                routen={wanderungen[verlauf.land as Land]}
                aktiv={zeigtVerlauf}
                onRouten={() => ladeRouten(verlauf.land as Land)}
                onWanderung={oeffneWanderung}
                onZurueck={() => setVerlauf(undefined)}
              />
            </div>
          )}
          {/* Bleibt im Hintergrund bestehen, damit nach «Zurück» alles noch offen und geladen ist. */}
          <div className="blatt" hidden={detail}>
            {reiter === "wandern" && (
              <>
                {hiesige === undefined && <p role="status">Wanderungen werden geladen …</p>}
                {hiesige === "fehler" && (
                  <p role="alert" className="warnung">
                    Die Wanderungen liessen sich nicht laden.{" "}
                    <button type="button" className="textknopf" onClick={() => ladeRouten(land)}>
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
                  Routen: {land === "ch" ? "Wanderland Schweiz (ASTRA)" : "OpenStreetMap, Höhen: Mapterhorn"}. Prüfe vor dem Start Wetter, Schnee und Sperrungen.
                </p>
              </>
            )}
            {reiter === "planen" && !planung.id && (
              <Rundweg
                bereit={bereit}
                orte={sichtbar.filter((o) => !NEBENBEI.includes(o.art))}
                onRunde={({ punkte, name, weg }) => {
                  planung.uebernimm(punkte, name);
                  zeigeRahmen(karte.current, rahmenLinie(weg.linie));
                }}
              />
            )}
            {reiter === "planen" && (
              <Planen
                planung={planung}
                touren={touren}
                onGespeicherte={() => {
                  waehleReiter("gespeichert");
                  setAblage("touren");
                }}
                onTour={oeffneTour}
                onZeiger={(anteil) => zeigeAnteil(planung.weg?.linie, anteil)}
              />
            )}
            {reiter === "gespeichert" && (
              <>
                <Unterteilung name="Gespeichertes" teile={ABLAGEN} gewaehlt={ablage} onWaehle={setAblage} />
                {ablage === "merkliste" && (
                  <Vorhabenliste
                    liste={liste}
                    besuche={besuche}
                    saison={jetzt()}
                    onOeffne={oeffneVorhaben}
                    onBesuch={(v) => v.ort && schalteBesuch(v.ort)}
                  />
                )}
                {ablage === "touren" && <MeineTouren touren={touren} bereit={kernStand === "bereit"} onTour={oeffneTour} />}
                {ablage === "besucht" && (
                  <>
                    <MeineOrte
                      besuche={besuche}
                      touren={[...gegangen, ...fremde]}
                      onOrt={oeffne}
                      onZeige={(besuchte) => zeigeRahmen(karte.current, rahmenUm(besuchte), 13)}
                    />
                    <button type="button" className="knopf" onClick={oeffneStand}>
                      Spielstand und Medaillen
                    </button>
                  </>
                )}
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
              {kanton ? (
                // Eigener Schlüssel, weil die Höhepunkte daneben schon den Namen des Kantons haben
                <Gebietskopf key={`kopf-${kanton}`} kanton={kanton} onAuftritt={() => setAuftritt(kanton)} />
              ) : (
                !umkreis && (
                  <button type="button" className="einladung" aria-haspopup="dialog" onClick={() => setWahlOffen(true)}>
                    <span aria-hidden="true">
                      {EINLADUNG[land].map((k) => (
                        <Umriss key={k} flaeche={kantone.find((f) => f.properties.kurz === k)} />
                      ))}
                    </span>
                    <strong>{land === "li" ? "Liechtenstein" : `${HIER.region} aussuchen`}</strong>
                    <Zeichen name="weiter" gross={20} />
                  </button>
                )
              )}
              <Unterteilung name="Was gezeigt wird" teile={teile} gewaehlt={teil} onWaehle={setGewaehlterTeil} />
              {kernStand === "fehler" && km > 0 && (
                <p role="alert">Dieser Browser kann den Umkreis nicht berechnen. Du siehst alle Orte.</p>
              )}
              {teil === "hoehepunkte" && kanton && bereit && (
                <Hoehepunkte key={kanton} kanton={kanton} orte={alle} onOrt={oeffne} />
              )}
              {teil === "ideen" && (
                <HeutePasst bereit={bereit} gemacht={gegangen.map((w) => w.id)} onWanderung={(w) => oeffneWanderung(w)} onOrt={oeffne} />
              )}
              {teil === "ideen" && (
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
              )}
              {teil === "geschichte" && (
                <section aria-labelledby="geschichte">
                  <Festungsliste land={land} onFestung={oeffneFestung} />
                  {meldung && <p role="alert">{meldung}</p>}
                  <h2 id="geschichte">Schlachten und Feldzüge zum Abspielen</h2>
                  <ul className="liste">
                    {VERLAEUFE.filter((v) => v.land === land).map((v) => (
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
                  {!VERLAEUFE.some((v) => v.land === land) && <p>In {LAENDER[land].name} gibt es noch keine. Schau in die Schweiz oder nach Österreich.</p>}
                  <label className="schalter-zeile">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={militaerAn}
                      onChange={() => aendere({ arten: [...arten.filter((a) => !MILITAER.includes(a)), ...(militaerAn ? [] : MILITAER)] })}
                    />
                    Bunker, Festungen und Schlachtorte auf der Karte zeigen
                  </label>
                </section>
              )}
              {teil === "orte" && kernStand === "bereit" && (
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
          auswahl={auswahl}
          meldung={meldung}
          onZu={() => setWahlOffen(false)}
          onLand={waehleLand}
          onStandort={zuMir}
          onKartenmitte={(weite) => {
            setWahlOffen(false);
            setzeUmkreis(weite, kartenmitte());
          }}
          onUmkreis={(weite) => {
            setWahlOffen(false);
            setzeUmkreis(weite, mitte);
          }}
          onWaehle={(kurz) => {
            setWahlOffen(false);
            setzeKanton(kurz);
            // Wer hier wählt, will den Auftritt sehen, auch beim zweiten Mal.
            if (reiter === "entdecken") setAuftritt(kurz);
          }}
        />
      )}
      {auftritt && (
        <Auftritt
          key={auftritt}
          kanton={auftritt}
          flaeche={kantone.find((k) => k.properties.kurz === auftritt)}
          orte={ortsdaten && ortsdaten !== "fehler" ? ortsdaten.orte : KEINE}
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
