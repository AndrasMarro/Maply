import type { ReactNode } from "react";
import type { Auswahl } from "./auswahl";
import { type Ebene, type Grundkarte, GRUNDKARTEN, grundkarteIn, gruppenIn } from "./ebenen";
import { LAND } from "./land";
import { ALLTAG, type Art, ARTEN, MILITAER, SYMBOL } from "./orte";
import { Zeichen } from "./Zeichen";

/** Es ist immer nur ein Abschnitt offen, sonst wird das Menü höher als der Bildschirm. */
const Abschnitt = ({ titel, stand, children }: { titel: string; stand: ReactNode; children: ReactNode }) => (
  <details name="kartenmenue">
    <summary>
      {titel}
      <small>{stand}</small>
      <Zeichen name="auf" gross={18} />
    </summary>
    <div>{children}</div>
  </details>
);

type Props = {
  auswahl: Auswahl;
  imSpiel: boolean;
  onAendere: (teil: Partial<Auswahl>) => void;
  onGrundkarte: (karte: Grundkarte) => void;
};

/** Alles, was die Karte zeigen kann, an einer Stelle */
export function Kartenmenue({ auswahl: { arten, nurText, ebenen, grundkarte }, imSpiel, onAendere, onGrundkarte }: Props) {
  const schalte = <T,>(liste: T[], was: T) => (liste.includes(was) ? liste.filter((x) => x !== was) : [...liste, was]);
  const karten = GRUNDKARTEN[LAND];
  const jetzige = grundkarteIn(LAND, grundkarte);
  const artwahl = (auswahl: Art[]) => (
    <div className="arten">
      {auswahl.map((art) => (
        <label key={art} className="chip">
          <input type="checkbox" checked={arten.includes(art)} onChange={() => onAendere({ arten: schalte(arten, art) })} />
          <img src={SYMBOL[art]} alt="" width="24" height="24" />
          <span>{ARTEN[art].name}</span>
        </label>
      ))}
    </div>
  );
  const an = (auswahl: Art[]) => {
    const n = auswahl.filter((a) => arten.includes(a)).length;
    return n === auswahl.length ? "alle" : n || "aus";
  };
  return (
    <details className="ebenen">
      <summary>
        <Zeichen name="ebenen" gross={18} />
        Auf der Karte
      </summary>
      <Abschnitt titel="Orte" stand={an(ALLTAG)}>
        {artwahl(ALLTAG)}
        <label className="schalter-zeile">
          <input type="checkbox" role="switch" checked={nurText} onChange={() => onAendere({ nurText: !nurText })} />
          Nur Orte mit Text zum Lesen
        </label>
      </Abschnitt>
      <Abschnitt titel="Geschichte und Militär" stand={an(MILITAER)}>
        {artwahl(MILITAER)}
      </Abschnitt>
      <Abschnitt titel="Kartenbild" stand={imSpiel ? "Spiel-Karte" : karten[jetzige]!.name}>
        {(Object.keys(karten) as Grundkarte[]).map((id) => (
          <label key={id}>
            <input type="radio" name="karte" checked={!imSpiel && jetzige === id} onChange={() => onGrundkarte(id)} />
            <span>
              {karten[id]!.name}
              {karten[id]!.hinweis && <small>{karten[id]!.hinweis}</small>}
            </span>
          </label>
        ))}
      </Abschnitt>
      {gruppenIn(LAND).map(({ gruppe, ebenen: angebot }) => (
        <Abschnitt key={gruppe} titel={gruppe} stand={angebot.filter((e) => ebenen.includes(e.id)).length || "aus"}>
          {angebot.map(({ id, name, hinweis }: { id: Ebene; name: string; hinweis?: string }) => (
            <label key={id}>
              <input type="checkbox" checked={ebenen.includes(id)} onChange={() => onAendere({ ebenen: schalte(ebenen, id) })} />
              <span>
                {name}
                {hinweis && <small>{hinweis}</small>}
              </span>
            </label>
          ))}
        </Abschnitt>
      ))}
    </details>
  );
}
