import { useState } from "react";
import { Anreise } from "./Anreise";
import type { Besuch } from "./besucht";
import { Infofenster } from "./Infofenster";
import { gebiete } from "./kantone";
import { LAND } from "./land";
import { type Liste, Merken } from "./Merken";
import { vorhabenOrt } from "./merkliste";
import { ARTEN, type Ort, SYMBOL } from "./orte";
import { alsDatum } from "./speicher";
import { type Eintrag, VERLAEUFE } from "./verlauf";
import { artikelLink, useArtikel } from "./wikipedia";

const ZUGANG = {
  öffentlich: "Öffentlich zugänglich",
  "nur von aussen": "Nur von aussen",
  "mit Bewilligung": "Nur mit Bewilligung",
  unbekannt: "Zugang unbekannt. Kläre vor dem Besuch ab, ob du hinein darfst.",
};

const QUELLE = {
  kriegsdenkmal: LAND === "at" ? "OpenStreetMap" : "Inventar der Armee- und Kriegsdenkmäler, OpenStreetMap",
  schlacht: "Wikidata, OpenStreetMap",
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
      {artikel.bild && (
        <figure>
          <img src={artikel.bild.quelle} alt="" />
          <figcaption>
            <a href={artikel.bild.seite} target="_blank" rel="noopener">
              Bild: Urheber und Lizenz
            </a>
          </figcaption>
        </figure>
      )}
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
  meter?: number;
  besuch?: Besuch;
  /** Der Browser hat den Besuch nicht gespeichert */
  ungesichert: boolean;
  liste: Liste;
  onBesuch: () => void;
  onZurueck: () => void;
  onUmgebung: () => void;
  onRoute: () => void;
  onVerlauf: (v: Eintrag) => void;
};

export function Ortskarte(p: Props) {
  const { ort, meter, besuch, ungesichert, liste, onBesuch, onZurueck, onUmgebung, onRoute, onVerlauf } = p;
  const verlauf = VERLAEUFE.find((v) => v.schlachten.includes(ort.id));
  const name = ort.name ?? ort.typ;
  const [fenster, setFenster] = useState(false);
  return (
    <article className="ortskarte" aria-labelledby="ort-name" tabIndex={-1}>
      <button type="button" className="textknopf" onClick={onZurueck}>
        ‹ Zurück
      </button>
      <header>
        <img src={SYMBOL[ort.art]} alt="" width="34" height="34" />
        <div>
          <h2 id="ort-name">{name}</h2>
          <p className="leise">
            {[ort.name ? ort.typ : ARTEN[ort.art].name, ort.jahr, ort.hoehe && `${ort.hoehe} m ü. M.`]
              .filter(Boolean)
              .join(", ")}
          </p>
          {ort.kanton && <p>{gebiete([ort.kanton])}</p>}
        </div>
      </header>
      <Merken id={ort.id} vorhaben={vorhabenOrt(ort, Boolean(besuch))} liste={liste} />
      <button type="button" className="besuch" aria-pressed={Boolean(besuch)} onClick={onBesuch}>
        Hier war ich
        {besuch && <small>{alsDatum(besuch.datum)}</small>}
      </button>
      {ungesichert && (
        <p role="alert" className="warnung">
          Dieser Browser speichert gerade nichts. Dein Besuch ist weg, sobald du die Seite schliesst.
        </p>
      )}
      {meter !== undefined && <p>{distanz(meter)} entfernt (Luftlinie)</p>}
      {ort.zugang && <p className={ort.zugang === "öffentlich" ? "zugang offen" : "zugang"}>{ZUGANG[ort.zugang]}</p>}
      {ort.info && <p>{ort.info}</p>}
      {ort.text && (
        <blockquote>
          <span className="leise">Inschrift</span>
          {ort.text}
        </blockquote>
      )}
      {verlauf && (
        <button type="button" className="knopf" onClick={() => onVerlauf(verlauf)}>
          Auf der Karte abspielen: {verlauf.titel}
        </button>
      )}
      {ort.wiki && <Wikipedia wiki={ort.wiki} />}
      <button type="button" className="knopf" onClick={() => setFenster(true)}>
        {ort.wiki ? "Ganzer Text und Fotos" : "Fotos und mehr"}
      </button>
      {fenster && <Infofenster ort={ort} onZu={() => setFenster(false)} />}
      {ort.offen && <p>Öffnungszeiten: {zeiten(ort.offen)}</p>}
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
      <Anreise ziel={ort} />
      <div className="knoepfe">
        <button type="button" onClick={onUmgebung}>
          Was gibt es in der Nähe?
        </button>
        <button type="button" onClick={onRoute}>
          Zu meiner Route hinzufügen
        </button>
      </div>
      <p className="leise">Ort: {QUELLE[ort.art as keyof typeof QUELLE] ?? "OpenStreetMap"}</p>
    </article>
  );
}
