import { type CSSProperties, useEffect, useRef } from "react";
import { auftrittsklang } from "./klang";
import { staerkeText, zahlText } from "./schlachtfeld";
import { useEbene } from "./stapel";
import { type Eintrag, SEITENFARBEN, truppenPfad, type Einheit, type Verlauf } from "./verlauf";
import { Zeichen } from "./Zeichen";

export const Truppe = ({ einheit }: { einheit: Einheit }) => (
  <i className="truppe" style={{ background: SEITENFARBEN[einheit.seite] }} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path fillRule="evenodd" d={truppenPfad(einheit)} />
    </svg>
  </i>
);

type Props = { eintrag: Eintrag; v: Verlauf; onFilm: () => void; onLos: () => void; onZu: () => void };

/** Die beiden Seiten stellen sich vor der Schlacht vor wie in einem Kampfspiel. */
export function Duell({ eintrag, v, onFilm, onLos, onZu }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const los = useRef<HTMLButtonElement>(null);
  useEbene(true, () => dialog.current?.close());
  useEffect(() => {
    dialog.current?.showModal();
    auftrittsklang();
    los.current?.focus({ preventScroll: true });
    dialog.current?.scrollTo(0, 0);
  }, []);
  return (
    <dialog ref={dialog} className="auftritt duell" aria-labelledby="duell-titel" onClose={onZu}>
      <div className="arena">
        <header>
          <p className="ansage">
            {eintrag.jahr}, {eintrag.ort}
          </p>
          <h2 id="duell-titel">{eintrag.titel}</h2>
          <p className="spruch">{v.spruch}</p>
        </header>
        <div className="gegner">
          {v.seiten.map((name, seite) => (
            <section key={name} style={{ "--seite": SEITENFARBEN[seite] } as CSSProperties}>
              <h3>
                {name}
                <small>≈ {zahlText(v.heere.mann[seite])} Mann</small>
              </h3>
              <ul>
                {Object.entries(v.einheiten)
                  .filter(([, e]) => e.seite === seite)
                  .map(([id, e]) => (
                    <li key={id}>
                      <Truppe einheit={e} />
                      <span>
                        {e.name}
                        {(e.mann || e.zahl) && <small>{staerkeText(e)}</small>}
                      </span>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
          <strong className="gegen" aria-hidden="true">
            VS
          </strong>
        </div>
        <p className="lage">{v.einleitung}</p>
        <div className="starten">
          <button
            type="button"
            className="los"
            ref={los}
            onClick={() => {
              dialog.current?.close();
              onFilm();
            }}
          >
            Als Film ansehen
          </button>
          <button
            type="button"
            className="los leiser"
            onClick={() => {
              onLos();
              dialog.current?.close();
            }}
          >
            Neben dem Text abspielen
          </button>
        </div>
        <button type="button" className="rund zu" aria-label="Auftritt schliessen" onClick={() => dialog.current?.close()}>
          <Zeichen name="zu" />
        </button>
      </div>
    </dialog>
  );
}
