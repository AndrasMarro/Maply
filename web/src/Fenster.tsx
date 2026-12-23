import { type ReactNode, useEffect, useId, useRef } from "react";
import { useEbene } from "./stapel";
import { Zeichen } from "./Zeichen";

type Props = { titel: string; unter?: string; art?: string; onZu: () => void; children: ReactNode };

/** Der gemeinsame Rahmen für alles, was sich über die Karte legt */
export function Fenster({ titel, unter, art, onZu, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEbene(true, () => dialog.current?.close());
  useEffect(() => dialog.current?.showModal(), []);
  return (
    // Ein Klick neben das Fenster trifft den Dialog selbst, ein Klick hinein seinen Inhalt.
    <dialog
      ref={dialog}
      className={art ? `fenster ${art}` : "fenster"}
      aria-labelledby={id}
      onClose={onZu}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
    >
      <div>
        <header>
          <div>
            <h2 id={id}>{titel}</h2>
            {unter && <p className="leise">{unter}</p>}
          </div>
          <button type="button" className="rund zu" aria-label="Schliessen" onClick={() => dialog.current?.close()}>
            <Zeichen name="zu" />
          </button>
        </header>
        <div className="fensterinhalt">{children}</div>
      </div>
    </dialog>
  );
}
