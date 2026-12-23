import { useEffect, useRef, useState } from "react";
import { type Abschnitt, type Foto, ladeFotos, ladeText } from "./fotos";
import { ARTEN, type Ort } from "./orte";
import { artikelLink } from "./wikipedia";

/** Alles zu einem Ort: Fotos zum Durchgehen und der ganze Text */
export function Infofenster({ ort, onZu }: { ort: Ort; onZu: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fotos, setFotos] = useState<Foto[] | "fehler">();
  const [text, setText] = useState<Abschnitt[] | "fehler" | undefined>(ort.wiki ? undefined : []);

  useEffect(() => {
    dialog.current?.showModal();
    const abbruch = new AbortController();
    const signal = AbortSignal.any([abbruch.signal, AbortSignal.timeout(15_000)]);
    const melde = (setze: (f: "fehler") => void) => (e: unknown) => {
      if (abbruch.signal.aborted) return;
      console.error("Infofenster", e);
      setze("fehler");
    };
    ladeFotos(ort, signal).then(setFotos, melde(setFotos));
    if (ort.wiki) ladeText(ort.wiki, signal).then(setText, melde(setText));
    return () => abbruch.abort();
  }, []);

  const wiki = ort.wiki && artikelLink(ort.wiki);
  return (
    // Ein Klick neben das Fenster trifft den Dialog selbst, ein Klick hinein seinen Inhalt.
    <dialog
      ref={dialog}
      className="fenster"
      aria-labelledby="fenster-titel"
      onClose={onZu}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div>
        <header>
          <div>
            <h2 id="fenster-titel">{ort.name ?? ort.typ}</h2>
            <p className="leise">{[ort.name ? ort.typ : ARTEN[ort.art].name, ort.jahr].filter(Boolean).join(", ")}</p>
          </div>
          <button type="button" className="zu" aria-label="Schliessen" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="m5 5 14 14M19 5 5 19" />
            </svg>
          </button>
        </header>
        <div className="fensterinhalt">
          {fotos === undefined && <p role="status">Fotos werden geladen …</p>}
          {fotos === "fehler" && <p role="alert">Die Fotos lassen sich gerade nicht laden.</p>}
          {fotos?.length === 0 && <p>Zu diesem Ort gibt es bei Wikimedia Commons noch keine Fotos.</p>}
          {Array.isArray(fotos) && fotos.length > 0 && <Galerie fotos={fotos} name={ort.name ?? ort.typ} />}
          {ort.info && <p>{ort.info}</p>}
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
        </div>
      </div>
    </dialog>
  );
}

/** Zum Wischen, mit den Pfeiltasten oder mit den Knöpfen */
function Galerie({ fotos, name }: { fotos: Foto[]; name: string }) {
  const streifen = useRef<HTMLDivElement>(null);
  const [nr, setNr] = useState(0);
  const foto = fotos[nr];
  const zu = (i: number) => {
    const s = streifen.current!;
    s.scrollTo({ left: i * s.clientWidth });
  };
  return (
    <figure className="galerie">
      <div
        ref={streifen}
        className="streifen"
        role="group"
        aria-label="Fotos"
        tabIndex={0}
        onScroll={(e) => setNr(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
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
        <span className="knoepfe">
          <button type="button" aria-label="Vorheriges Foto" disabled={nr === 0} onClick={() => zu(nr - 1)}>
            ‹
          </button>
          <span role="status">
            {nr + 1} von {fotos.length}
          </span>
          <button type="button" aria-label="Nächstes Foto" disabled={nr === fotos.length - 1} onClick={() => zu(nr + 1)}>
            ›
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
