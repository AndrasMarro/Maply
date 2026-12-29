import { useEffect, useRef, useState } from "react";
import { Fenster } from "./Fenster";
import { type Abschnitt, type Foto, ladeFotos, ladeText } from "./fotos";
import { ARTEN, googleMaps, type Ort } from "./orte";
import { Luftbild } from "./Ortsbild";
import { artikelLink } from "./wikipedia";
import { Zeichen } from "./Zeichen";

/** Alles zu einem Ort: Fotos zum Durchgehen und der ganze Text. `onKarte` öffnet ihn auf der Karte. */
export function Infofenster({ ort, onZu, onKarte }: { ort: Ort; onZu: () => void; onKarte?: () => void }) {
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [sucht, setSucht] = useState(true);
  const [text, setText] = useState<Abschnitt[] | "fehler" | undefined>(ort.wiki ? undefined : []);

  useEffect(() => {
    const abbruch = new AbortController();
    const signal = AbortSignal.any([abbruch.signal, AbortSignal.timeout(15_000)]);
    // Die Suche nach Fotos braucht mit zweitem Versuch etwas länger als der Text.
    ladeFotos(ort, AbortSignal.any([abbruch.signal, AbortSignal.timeout(25_000)]), setFotos).then(() => abbruch.signal.aborted || setSucht(false));
    if (ort.wiki) {
      ladeText(ort.wiki, signal).then(setText, (e) => {
        if (abbruch.signal.aborted) return;
        console.error("Infofenster", e);
        setText("fehler");
      });
    }
    return () => abbruch.abort();
  }, []);

  const wiki = ort.wiki && artikelLink(ort.wiki);
  return (
    <Fenster
      titel={ort.name ?? ort.typ}
      unter={[ort.name ? ort.typ : ARTEN[ort.art].name, ort.jahr].filter(Boolean).join(", ")}
      onZu={onZu}
    >
      {fotos.length > 0 ? (
        <Galerie fotos={fotos} name={ort.name ?? ort.typ} />
      ) : (
        <figure className="vonoben">
          <Luftbild ort={ort} />
          <figcaption role="status" className="leise">
            {sucht ? "Fotos werden gesucht …" : "Freie Fotos hat Maply hier keine gefunden. Bei Google Maps gibt es vielleicht welche."}
          </figcaption>
        </figure>
      )}
      <div className="knoepfe">
        {onKarte && (
          <button type="button" onClick={onKarte}>
            <Zeichen name="karte" gross={20} />
            Auf der Karte zeigen
          </button>
        )}
        <a href={googleMaps(ort)} target="_blank" rel="noopener">
          <Zeichen name="route" gross={20} />
          Google Maps
        </a>
      </div>
      {ort.info && <p className="angaben">{ort.info}</p>}
      {ort.text && (
        <blockquote>
          <span className="leise">Inschrift</span>
          {ort.text}
        </blockquote>
      )}
      {text === undefined && <p role="status">Text wird geladen …</p>}
      {text === "fehler" && <p role="alert">Der Text lässt sich gerade nicht laden.</p>}
      {Array.isArray(text) && (
        <div className="artikel" lang={ort.wiki?.slice(0, 2)}>
          {text.map((a, i) => (
            <section key={i}>
              {a.titel && <h3>{a.titel}</h3>}
              {a.text.split(/\n+/).map((absatz, j) => absatz && <p key={j}>{absatz}</p>)}
            </section>
          ))}
        </div>
      )}
      {wiki && (
        <p className="leise">
          Text:{" "}
          <a href={`${wiki.basis}/wiki/${wiki.titel}`} target="_blank" rel="noopener">
            Wikipedia
          </a>
          , CC BY-SA 4.0
        </p>
      )}
      {!ort.wiki && !ort.info && !ort.text && (
        <p>
          Einen Artikel gibt es zu diesem Ort nicht.{" "}
          {ort.web && (
            <a href={ort.web} target="_blank" rel="noopener">
              Auf der Website steht mehr.
            </a>
          )}
        </p>
      )}
    </Fenster>
  );
}

/** Zum Wischen, mit den Pfeiltasten oder mit den Knöpfen. Ein Klick aufs Foto füllt damit den Bildschirm. */
function Galerie({ fotos, name }: { fotos: Foto[]; name: string }) {
  const streifen = useRef<HTMLDivElement>(null);
  const [nr, setNr] = useState(0);
  const [gross, setGross] = useState(false);
  const foto = fotos[nr];
  const zu = (i: number, behavior?: ScrollBehavior) => {
    const s = streifen.current!;
    s.scrollTo({ left: i * s.clientWidth, behavior });
  };
  // Die Fotos sind nun breiter oder schmaler, das gezeigte soll stehen bleiben.
  useEffect(() => zu(nr, "instant"), [gross]);
  return (
    <figure className={gross ? "galerie gross" : "galerie"}>
      <div
        ref={streifen}
        className="streifen"
        role="group"
        aria-label="Fotos"
        tabIndex={0}
        onScroll={(e) => setNr(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onClick={() => setGross(!gross)}
        onKeyDown={(e) => {
          const schritt = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!schritt) return;
          e.preventDefault();
          zu(nr + schritt);
        }}
      >
        {fotos.map((f, i) => (
          // Nur das gezeigte Foto und seine Nachbarn laden
          <img key={f.seite} src={Math.abs(i - nr) < 2 ? f.quelle : undefined} alt={`${name}: ${f.titel}`} />
        ))}
      </div>
      <figcaption>
        <span className="blaettern">
          <button type="button" className="rund" aria-label="Vorheriges Foto" disabled={nr === 0} onClick={() => zu(nr - 1)}>
            <Zeichen name="zurueck" />
          </button>
          <span role="status">
            {nr + 1} von {fotos.length}
          </span>
          <button
            type="button"
            className="rund"
            aria-label="Nächstes Foto"
            disabled={nr === fotos.length - 1}
            onClick={() => zu(nr + 1)}
          >
            <Zeichen name="weiter" />
          </button>
          <button type="button" className="rund" aria-label="Foto gross zeigen" aria-pressed={gross} onClick={() => setGross(!gross)}>
            <Zeichen name="gross" />
          </button>
        </span>
        <small>
          {foto.titel}. Foto: {foto.urheber},{" "}
          <a href={foto.seite} target="_blank" rel="noopener">
            {foto.lizenz}
          </a>
        </small>
      </figcaption>
    </figure>
  );
}
