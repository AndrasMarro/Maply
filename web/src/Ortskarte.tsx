import { useMemo, useState } from "react";
import { marktzeit } from "./advent";
import { Anlagenblatt } from "./Anlagenblatt";
import { Anreise } from "./Anreise";
import type { Besuch } from "./besucht";
import { Besichtigung } from "./Festungsliste";
import { festungAn } from "./festungen";
import { bildname, useOrtsbild } from "./fotos";
import { Infofenster } from "./Infofenster";
import { jetzt } from "./jahreszeit";
import { gebiete, landVon } from "./kantone";
import { type Liste, Merken } from "./Merken";
import { vorhabenOrt } from "./merkliste";
import { type Halt, naechsteUbahn, useNetz } from "./netz";
import { Linien } from "./Haltestellenkarte";
import { ARTEN, googleMaps, type Ort, SYMBOL } from "./orte";
import { Ortsbild } from "./Ortsbild";
import { alsDatum } from "./speicher";
import { Tourenzeilen } from "./Tourenliste";
import { type Eintrag, VERLAEUFE } from "./verlauf";
import { vorbeiAn, type Wanderung } from "./wanderungen";
import { artikelLink, useArtikel } from "./wikipedia";
import { Zeichen } from "./Zeichen";
import { Zurueck } from "./Zurueck";

const ZUGANG = {
  öffentlich: "Öffentlich zugänglich",
  "nur von aussen": "Nur von aussen",
  "mit Bewilligung": "Nur mit Bewilligung",
  privat: "Verkauft und heute in privatem Besitz. Schau nur von aussen.",
  zurückgebaut: "Laut Inventar zurückgebaut. Vor Ort ist vielleicht nichts mehr zu sehen.",
  unbekannt: "Zugang unbekannt. Kläre vor dem Besuch ab, ob du hinein darfst.",
};

const QUELLE = {
  // Das Inventar der Armee gibt es nur in der Schweiz.
  kriegsdenkmal: "Inventar der Armee- und Kriegsdenkmäler, OpenStreetMap",
  schlacht: "Wikidata, OpenStreetMap",
  advent: "OpenStreetMap, Daten von den Veranstaltern und den Tourismusseiten",
};

/** Öffnungszeiten stehen in OpenStreetMap mit englischen Kürzeln. */
const KUERZEL: Record<string, string> = {
  Tu: "Di",
  We: "Mi",
  Th: "Do",
  Su: "So",
  PH: "Feiertage",
  Mar: "März",
  May: "Mai",
  Oct: "Okt",
  Dec: "Dez",
  off: "geschlossen",
  closed: "geschlossen",
  "24/7": "immer offen",
};
const zeiten = (s: string) =>
  s.replace(/24\/7|[A-Za-z]+/g, (w) => KUERZEL[w] ?? w).replaceAll(";", ",");

export const distanz = (meter: number) =>
  meter < 950 ? `${Math.round(meter / 10) * 10} m` : `${(meter / 1000).toFixed(1).replace(".", ",")} km`;

/** Steht schon da, bevor der Text geladen ist, und bei jedem Ort. */
function Titelbild({ ort, onBild }: { ort: Ort; onBild: () => void }) {
  const bild = useOrtsbild(ort);
  return (
    <figure>
      <button type="button" className="bildknopf" onClick={onBild}>
        <Ortsbild ort={ort} quelle={bild?.quelle} />
        <span>
          <Zeichen name="bilder" gross={18} />
          Alle Fotos
        </span>
      </button>
      <figcaption>
        {bild ? (
          <a href={bild.seite} target="_blank" rel="noopener">
            {ort.bild ? bildname(ort.bild) : "Bild"}: Urheber und Lizenz
          </a>
        ) : (
          `Luftbild: ${landVon(ort.kanton) === "at" ? "basemap.at" : "swisstopo"}`
        )}
      </figcaption>
    </figure>
  );
}

function Wikipedia({ wiki }: { wiki: string }) {
  const artikel = useArtikel(wiki);
  if (!artikel) return <p className="leise" role="status">Text wird geladen …</p>;
  const { basis, titel } = artikelLink(wiki);
  if (artikel === "fehler") {
    return (
      <p>
        Der Text lässt sich gerade nicht laden.{" "}
        <a href={`${basis}/wiki/${titel}`} target="_blank" rel="noopener">
          Artikel auf Wikipedia öffnen
        </a>
      </p>
    );
  }
  return (
    <>
      <p lang={wiki.slice(0, wiki.indexOf(":"))}>{artikel.text}</p>
      <p className="leise">
        Text:{" "}
        <a href={artikel.link} target="_blank" rel="noopener">
          Wikipedia
        </a>
        , CC BY-SA 4.0
      </p>
    </>
  );
}

type Props = {
  ort: Ort;
  /** Nummer in der offenen Ausflugsidee, sonst 0 */
  halt: number;
  meter?: number;
  besuch?: Besuch;
  /** Der Browser hat den Besuch nicht gespeichert */
  ungesichert: boolean;
  liste: Liste;
  /** Leer, solange der Rechenkern oder die Wanderungen fehlen */
  routen: Wanderung[];
  onWanderung: (w: Wanderung) => void;
  onBesuch: () => void;
  /** Ergänzt «Zurück» */
  wohin?: string;
  onZurueck: () => void;
  onUmgebung: () => void;
  onRoute: () => void;
  onVerlauf: (v: Eintrag) => void;
  onHalt: (h: Halt) => void;
};

export function Ortskarte(p: Props) {
  const { ort, halt, meter, besuch, ungesichert, liste, onBesuch, wohin, onZurueck, onUmgebung, onRoute, onVerlauf, onHalt } = p;
  const verlauf = VERLAEUFE.find((v) => v.schlachten.includes(ort.id));
  const name = ort.name ?? ort.typ;
  const [fenster, setFenster] = useState(false);
  const ubahn = naechsteUbahn(useNetz(ort.kanton === "Wien"), ort);
  const festung = festungAn(ort.id);
  const vorbei = useMemo(() => (p.routen.length ? vorbeiAn(ort, p.routen, jetzt()).slice(0, 3) : []), [ort, p.routen]);
  return (
    <article className="ortskarte" aria-labelledby="ort-name" tabIndex={-1}>
      <Zurueck wohin={wohin} onClick={onZurueck} />
      <header>
        <img src={SYMBOL[ort.art]} alt="" width="34" height="34" />
        <div>
          <h2 id="ort-name">{name}</h2>
          <p className="leise">
            {[ort.name ? ort.typ : ARTEN[ort.art].name, ort.jahr, ort.hoehe && `${ort.hoehe} m ü. M.`]
              .filter(Boolean)
              .join(", ")}
          </p>
          {halt > 0 && <p>Halt {halt} deiner Ausflugsidee</p>}
          {ort.kanton && <p>{gebiete([ort.kanton])}</p>}
        </div>
      </header>
      {verlauf && (
        <button type="button" className="zur-schlacht" onClick={() => onVerlauf(verlauf)}>
          <span>
            <small>{verlauf.jahr}, zum Abspielen</small>
            {verlauf.titel}
          </span>
          <Zeichen name="hilfe" gross={26} />
        </button>
      )}
      <div className="aktionen">
        <Merken id={ort.id} vorhaben={vorhabenOrt(ort, Boolean(besuch))} liste={liste} />
        <button type="button" className="besuch" aria-pressed={Boolean(besuch)} onClick={onBesuch}>
          Hier war ich
          {besuch && <small>{alsDatum(besuch.datum)}</small>}
        </button>
        <button type="button" onClick={onRoute}>
          <Zeichen name="planen" />
          Zur Route
        </button>
        <a href={googleMaps(ort)} target="_blank" rel="noopener">
          <Zeichen name="route" />
          Google Maps
        </a>
      </div>
      {ungesichert && (
        <p role="alert" className="warnung">
          Dieser Browser speichert gerade nichts. Dein Besuch ist weg, sobald du die Seite schliesst.
        </p>
      )}
      {meter !== undefined && <p>{distanz(meter)} entfernt (Luftlinie)</p>}
      {festung && <Besichtigung f={festung} />}
      {!festung && ort.zugang && <p className={ort.zugang === "öffentlich" ? "zugang offen" : "zugang"}>{ZUGANG[ort.zugang]}</p>}
      {ort.art === "lost" && ort.zugang === "nur von aussen" && (
        <p className="warnung">Verlassen heisst nicht herrenlos: Drinnen drohen Einsturz und eine Anzeige.</p>
      )}
      {/* Von Hand beschriebene Orte sagen selbst, was man dort darf. */}
      {ort.art === "lost" && !ort.zugang && !ort.info && <p className="zugang">{ZUGANG.unbekannt}</p>}
      {ort.art === "advent" && <p className="zugang offen">{marktzeit(ort.dauer).text}</p>}
      {ort.info && <p className="angaben">{ort.info}</p>}
      {ort.anlage && <Anlagenblatt ort={ort} />}
      {ort.text && (
        <blockquote>
          <span className="leise">Inschrift</span>
          {ort.text}
        </blockquote>
      )}
      <Titelbild ort={ort} onBild={() => setFenster(true)} />
      {ort.wiki && <Wikipedia wiki={ort.wiki} />}
      <button type="button" className="knopf" onClick={() => setFenster(true)}>
        <Zeichen name="bilder" gross={20} />
        {ort.wiki ? "Ganzer Text und Fotos" : "Fotos und mehr"}
      </button>
      {fenster && <Infofenster ort={ort} onZu={() => setFenster(false)} />}
      {ort.offen && !festung && <p>Öffnungszeiten: {zeiten(ort.offen)}</p>}
      {(ort.web || ort.pdf) && (
        <p className="links">
          {ort.pdf && (
            <a href={ort.pdf} target="_blank" rel="noopener">
              Objektblatt der Armee (PDF)
            </a>
          )}
          {ort.web && (
            <a href={ort.web} target="_blank" rel="noopener">
              Website
            </a>
          )}
        </p>
      )}
      {ubahn && (
        <button type="button" className="knopf ubahn" onClick={() => onHalt(ubahn.halt)}>
          <Linien namen={ubahn.halt.linien.filter((l) => l.startsWith("U"))} />
          {ubahn.halt.name}
          <span className="meter">{distanz(ubahn.meter)}</span>
        </button>
      )}
      {vorbei.length > 0 && (
        <section aria-labelledby="vorbei">
          <h3 id="vorbei">Wanderungen hier vorbei</h3>
          <Tourenzeilen funde={vorbei} weit="neben dem Weg" onOeffne={p.onWanderung} />
        </section>
      )}
      <Anreise ziel={ort} />
      <div className="knoepfe">
        <button type="button" onClick={onUmgebung}>
          <Zeichen name="karte" gross={20} />
          Was gibt es in der Nähe?
        </button>
      </div>
      <p className="leise">
        Ort:{" "}
        {[ort.anlage && "Inventar der Kampf- und Führungsbauten", !/^(wien|adab)/.test(ort.id) && ((ort.art !== "kriegsdenkmal" || landVon(ort.kanton) !== "at") && QUELLE[ort.art as keyof typeof QUELLE] || "OpenStreetMap"), ort.quelle && "Stadt Wien – data.wien.gv.at, CC BY 4.0"]
          .filter(Boolean)
          .join("; ")}
      </p>
    </article>
  );
}
