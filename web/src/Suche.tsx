import { useEffect, useMemo, useState } from "react";
import { LAENDER, LAND } from "./land";
import { type Ort, SYMBOL } from "./orte";
import { type Eintrag, VERLAEUFE } from "./verlauf";

/** Ein Ort oder eine Adresse von swisstopo oder aus OpenStreetMap */
export type Stelle = {
  name: string;
  typ: string;
  lon: number;
  lat: number;
  rahmen: [number, number, number, number];
  gemeinde: boolean;
};

/** Umgangssprachliche Namen, unter denen ein Ort in den Daten nicht vorkommt */
const AUCH_GENANNT: Record<string, string> = {
  russischesdenkmal: "suworowdenkmal",
  russendenkmal: "suworowdenkmal",
};

/** Für den Vergleich: ohne Akzente, Leerzeichen und Bindestriche */
const schlicht = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();

/** Schreibweise im Suchindex von swisstopo: «Brücke» heisst dort «bruecke» */
const alsAscii = (s: string) =>
  s
    .toLowerCase()
    .replace(/[äöü]/g, (z) => ({ ä: "ae", ö: "oe", ü: "ue" })[z]!)
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

/** Sucht in allen Ländern, der Bund kennt auch Liechtenstein. Das, in dem man gerade ist, geht vor, und fällt ein Dienst aus, genügt der andere. */
async function sucheStellen(text: string, signal: AbortSignal) {
  const beide = [sucheInDerSchweiz(text, signal), sucheInOesterreich(text, signal)];
  const [hier, dort] = await Promise.allSettled(LAND === "at" ? beide.reverse() : beide);
  if (hier.status === "rejected" && dort.status === "rejected") throw hier.reason;
  const funde = (f: typeof hier) => (f.status === "fulfilled" ? f.value : []);
  return [...funde(hier), ...funde(dort).slice(0, 4)];
}

/** Was Photon findet, in unseren Worten */
const ARTEN: Record<string, string> = {
  house: "Adresse",
  street: "Strasse",
  locality: "Flurname",
  district: "Ortsteil",
  city: "Ort",
  county: "Bezirk",
  state: "Bundesland",
  peak: "Gipfel",
  station: "Bahnhof",
  halt: "Bahnhof",
  bus_stop: "Haltestelle",
  water: "Gewässer",
};

async function sucheInOesterreich(text: string, signal: AbortSignal): Promise<Stelle[]> {
  // Der Rahmen reicht weit nach Bayern, darum mehr Treffer holen als zeigen.
  const frage = new URLSearchParams({ q: text, lang: "de", limit: "40", bbox: LAENDER.at.rahmen.join() });
  for (const ohne of ["office", "shop", "building", "landuse", "amenity:townhall"]) frage.append("osm_tag", `!${ohne}`);
  const antwort = await fetch(`https://photon.komoot.io/api/?${frage}`, { signal });
  if (!antwort.ok) throw new Error(`Suche: HTTP ${antwort.status}`);
  const { features } = (await antwort.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: Record<string, string | undefined> & { extent?: number[] } }[];
  };
  const hier = features.filter(({ properties: p }) => p.countrycode === "AT");
  const istDorf = (p: (typeof hier)[number]["properties"]) => p.osm_key === "place" && p.osm_value !== "state";
  const stellen = hier
    // Eine Gemeinde steht dort, wo ihr Dorf ist. Ihre Mitte liegt oft auf einem Berg.
    .map((f) => {
      const dorf = f.properties.osm_key === "boundary" && hier.find(({ properties: p }) => istDorf(p) && p.name === f.properties.name);
      return dorf ? { ...f, geometry: dorf.geometry } : f;
    })
    .filter(({ properties: p }, _, alle) => !istDorf(p) || !alle.some((f) => f.properties.osm_key === "boundary" && f.properties.name === p.name))
    .map(({ geometry, properties: p }): Stelle => {
      const [lon, lat] = geometry.coordinates;
      // Photon nennt West, Nord, Ost, Süd.
      const [w, n, o, s] = p.extent ?? [lon, lat, lon, lat];
      const adresse = [p.street, p.housenumber].filter(Boolean).join(" ");
      const art = p.name && p.type === "house" && !ARTEN[p.osm_value ?? ""] ? "" : (ARTEN[p.osm_value ?? ""] ?? ARTEN[p.type ?? ""]);
      return {
        name: p.name ?? adresse,
        typ: [art, p.city !== p.name && p.city, p.state !== p.name && p.state].filter(Boolean).join(", "),
        lon,
        lat,
        rahmen: [w, s, o, n],
        gemeinde: p.type === "city",
      };
    })
    .filter((s) => s.name);
  return stellen.filter((s, i) => stellen.findIndex((t) => t.name === s.name && t.typ === s.typ) === i).slice(0, 8);
}

async function sucheInDerSchweiz(text: string, signal: AbortSignal): Promise<Stelle[]> {
  const frage = new URLSearchParams({
    type: "locations",
    origins: "gg25,zipcode,gazetteer,address",
    sr: "4326",
    lang: "de",
    limit: "8",
    searchText: text,
  });
  const antwort = await fetch(`https://api3.geo.admin.ch/rest/services/api/SearchServer?${frage}`, { signal });
  if (!antwort.ok) throw new Error(`Suche: HTTP ${antwort.status}`);
  const { results } = (await antwort.json()) as {
    results: { attrs: { origin: string; label: string; detail: string; lon: number; lat: number; geom_st_box2d: string } }[];
  };
  // Ohne echten Treffer schlägt der Dienst ähnlich klingende Orte vor, die niemand gemeint hat.
  const worte = alsAscii(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const stellen = results
    // Der Name steht vorn. Bei Grossregionen wie «Mittelland» folgen Hunderte Gemeinden, da passt fast jedes Wort.
    .filter(({ attrs }) => worte.length === 0 || worte.some((w) => attrs.detail.slice(0, 80).includes(w)))
    .map(({ attrs: a }) => {
      const doc = new DOMParser().parseFromString(a.label, "text/html");
      const typ = doc.querySelector("i")?.textContent ?? "";
      doc.querySelector("i")?.remove();
      const zahlen = a.geom_st_box2d.match(/-?[\d.]+/g)?.slice(1).map(Number) ?? [];
      return {
        // Orte in Liechtenstein haben keinen Kanton in der Klammer.
        name: (doc.body.textContent.length > 200 ? doc.body.textContent.split(" (")[0] : doc.body.textContent).replace("()", "").replace(/\s+/g, " ").trim(),
        typ: typ.replace("Flurname swisstopo", "Flurname"),
        lon: a.lon,
        lat: a.lat,
        rahmen: (zahlen.length === 4 ? zahlen : [a.lon, a.lat, a.lon, a.lat]) as Stelle["rahmen"],
        gemeinde: a.origin === "gg25",
      };
    });
  return stellen
    .filter((s, i) => stellen.findIndex((t) => t.name === s.name && t.typ === s.typ) === i)
    .map((s) => {
      // Die Mitte einer Gemeindefläche liegt gern auf einem Berg, gemeint ist das Dorf.
      const dorf = s.gemeinde && stellen.find((t) => !t.gemeinde && /^(Ort)?$/.test(t.typ) && t.name.startsWith(s.name));
      return dorf ? { ...s, lon: dorf.lon, lat: dorf.lat } : s;
    });
}

/** Eine Wanderroute mit allen Etappen */
export type Route = { route: string; anzahl: number; etappen: boolean };

type Props = {
  orte: Ort[];
  routen: Route[];
  onOrt: (o: Ort) => void;
  onStelle: (s: Stelle) => void;
  onRoute: (route: string) => void;
  onVerlauf: (v: Eintrag) => void;
  /** Jemand will suchen: Zeit, die Orte aller Länder zu laden */
  onAnfang: () => void;
};

export function Suche({ orte, routen, onOrt, onStelle, onRoute, onVerlauf, onAnfang }: Props) {
  const [text, setText] = useState("");
  const [stellen, setStellen] = useState<Stelle[]>([]);
  const [zustand, setZustand] = useState<"ruht" | "sucht" | "fehler">("ruht");
  const [enter, setEnter] = useState(false);

  const verzeichnis = useMemo(
    () => orte.filter((o) => o.name).map((ort) => ({ ort, name: schlicht(ort.name!) })),
    [orte],
  );
  const eigene = useMemo(() => {
    const s = schlicht(text);
    if (s.length < 2) return [];
    const gesucht = AUCH_GENANNT[s] ?? s;
    return verzeichnis
      .filter(({ name }) => name.includes(gesucht))
      .map(({ ort, name }) => ({
        ort,
        // Genauer Name zuerst, dann Orte mit Artikel, dann Namen, die so beginnen
        rang: (name === gesucht ? 0 : 4) + (ort.wiki ? 0 : 2) + (name.startsWith(gesucht) ? 0 : 1),
        laenge: name.length,
      }))
      .sort((a, b) => a.rang - b.rang || a.laenge - b.laenge || (b.ort.rang ?? 0) - (a.ort.rang ?? 0))
      .slice(0, 5)
      .map((t) => t.ort);
  }, [text, verzeichnis]);

  const wege = useMemo(() => {
    const s = schlicht(text);
    return s.length < 3 ? [] : routen.filter((r) => schlicht(r.route).includes(s)).slice(0, 3);
  }, [text, routen]);

  /** Schlachten findet man auch, wenn ihre Ebene aus ist. «Schlacht von Laupen» meint die «Schlacht bei Laupen». */
  const schlachten = useMemo(() => {
    const worte = text.split(/\s+/).map(schlicht).filter((w) => w.length > 2 && !/^(von|vom|bei|der|die|das|den)$/.test(w));
    return worte.length ? VERLAEUFE.filter((v) => worte.every((w) => schlicht(v.titel + v.jahr).includes(w))).slice(0, 3) : [];
  }, [text]);

  useEffect(() => {
    setStellen([]);
    setEnter(false);
    if (text.trim().length < 2) {
      setZustand("ruht");
      return;
    }
    setZustand("sucht");
    const abbruch = new AbortController();
    const warten = setTimeout(() => {
      sucheStellen(text.trim(), abbruch.signal).then(
        (s) => {
          setStellen(s);
          setZustand("ruht");
        },
        (e) => {
          if (abbruch.signal.aborted) return;
          console.error("Suche", e);
          setZustand("fehler");
        },
      );
    }, 250);
    return () => {
      clearTimeout(warten);
      abbruch.abort();
    };
  }, [text]);

  const nimmOrt = (o: Ort) => {
    setText("");
    onOrt(o);
  };
  const nimmStelle = (s: Stelle) => {
    setText("");
    onStelle(s);
  };
  const nimmRoute = ({ route }: Route) => {
    setText("");
    onRoute(route);
  };
  const nimmVerlauf = (v: Eintrag) => {
    setText("");
    onVerlauf(v);
  };
  const offen = text.trim().length >= 2;

  // Heisst eine Gemeinde genau so, ist fast immer sie gemeint: «Murten (FR)» vor «Murtenholzhütte».
  const genau = stellen.filter((s) => s.gemeinde && schlicht(s.name.replace(/\(.*/, "")) === schlicht(text)).slice(0, 1);
  // Wer «Murtenlauf» schreibt, meint die Strecke. Wer «Suworow» schreibt, eher das Denkmal.
  const zuerst = wege.filter((r) => schlicht(r.route).startsWith(schlicht(text)));
  const vorschlaege: (Ort | Stelle | Route | Eintrag)[] = [
    ...genau,
    ...zuerst,
    ...eigene,
    ...schlachten,
    ...wege.filter((r) => !zuerst.includes(r)),
    ...stellen.filter((s) => !genau.includes(s)),
  ];
  const nimm = (v: Ort | Stelle | Route | Eintrag) =>
    "titel" in v ? nimmVerlauf(v) : "route" in v ? nimmRoute(v) : "rahmen" in v ? nimmStelle(v) : nimmOrt(v);

  // Enter wartet auf die Ortssuche, damit schnelles Tippen nicht beim falschen Ort landet.
  useEffect(() => {
    if (!enter || zustand === "sucht") return;
    setEnter(false);
    if (vorschlaege[0]) nimm(vorschlaege[0]);
  }, [enter, zustand]);

  return (
    <search className="suche">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setEnter(true);
        }}
      >
        <input
          type="search"
          aria-label="Ort, Sehenswürdigkeit oder Wanderroute suchen"
          placeholder="Ort, Sehenswürdigkeit, Route"
          value={text}
          onFocus={onAnfang}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setText("")}
          autoComplete="off"
          enterKeyHint="search"
        />
      </form>
      {offen && (
        <div className="vorschlaege">
          <ul>
            {vorschlaege.map((v, i) => (
              <li key={i}>
                <button type="button" onClick={() => nimm(v)}>
                  {"art" in v || "titel" in v ? (
                    <img src={SYMBOL["art" in v ? v.art : "schlacht"]} alt="" width="26" height="26" />
                  ) : (
                    <span className={"route" in v ? "punkt weg" : "punkt"} aria-hidden="true" />
                  )}
                  {"titel" in v ? (
                    <span>
                      {v.titel}
                      <small>Zum Abspielen, {v.jahr}</small>
                    </span>
                  ) : "route" in v ? (
                    <span>
                      {v.route}
                      <small>{v.anzahl > 1 ? `${v.anzahl} ${v.etappen ? "Etappen" : "Wanderungen"}` : "Wanderung"}</small>
                    </span>
                  ) : (
                    <span>
                      {v.name}
                      {v.typ && <small>{"kanton" in v && v.kanton ? `${v.typ}, ${v.kanton}` : v.typ}</small>}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <p role="status">
            {zustand === "sucht" && "Suche läuft …"}
            {zustand === "fehler" && "Die Ortssuche antwortet nicht. Versuch es später noch einmal."}
            {zustand === "ruht" && !vorschlaege.length && "Nichts gefunden. Versuch es mit dem Ortsnamen."}
          </p>
        </div>
      )}
    </search>
  );
}
