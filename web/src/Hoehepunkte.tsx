import { useMemo, useState } from "react";
import { reiz } from "./ausflug";
import { useBilder } from "./fotos";
import { kantonName } from "./kantone";
import { Infofenster } from "./Infofenster";
import { HIER } from "./land";
import { ARTEN, type Ort, SYMBOL } from "./orte";
import { Zeichen } from "./Zeichen";

const PRO_SEITE = 8;

/** Das Wichtigste zuerst: von Hand gewählte Orte, dann bekannte. Höchstens zwei der gleichen Art pro Seite. */
export function reihenfolge(orte: Ort[]) {
  const rest = orte.filter((o) => o.name && ARTEN[o.art].datei === "orte" && (o.tipp || o.wiki));
  rest.sort((a, b) => Number(b.tipp ?? 0) - Number(a.tipp ?? 0) || reiz(b) - reiz(a) || (b.rang ?? 0) - (a.rang ?? 0));
  const liste: Ort[] = [];
  while (rest.length) {
    const arten: Partial<Record<Ort["art"], number>> = {};
    const seite: Ort[] = [];
    for (const o of rest) {
      if (seite.length === PRO_SEITE) break;
      const n = arten[o.art] ?? 0;
      if (n >= 2 && !o.tipp) continue;
      arten[o.art] = n + 1;
      seite.push(o);
    }
    liste.push(...seite);
    const genommen = new Set(seite);
    rest.splice(0, rest.length, ...rest.filter((o) => !genommen.has(o)));
  }
  return liste;
}

type Props = {
  kanton: string;
  orte: Ort[];
  onOrt: (o: Ort) => void;
  onAuftritt: () => void;
  onZu: () => void;
};

export function Hoehepunkte({ kanton, orte, onOrt, onAuftritt, onZu }: Props) {
  const [imFenster, setImFenster] = useState<Ort>();
  const [seiten, setSeiten] = useState(1);
  const alle = useMemo(() => reihenfolge(orte.filter((o) => o.kanton === kanton)), [orte, kanton]);
  const gezeigt = alle.slice(0, seiten * PRO_SEITE);
  const bilder = useBilder(gezeigt.flatMap((o) => o.wiki ?? []));
  return (
    <section aria-labelledby="hoehepunkte">
      <h2 id="hoehepunkte">Höhepunkte: {kantonName(kanton)}</h2>
      <div className="knoepfe">
        <button type="button" onClick={onAuftritt}>
          <Zeichen name="hilfe" gross={20} />
          Auftritt
        </button>
        <button type="button" onClick={onZu}>
          <Zeichen name="zu" gross={20} />
          {HIER.ganz}
        </button>
      </div>
      <ul className="kacheln">
        {gezeigt.map((o) => (
          <li key={o.id}>
            <button type="button" className="bild" aria-label={`Fotos: ${o.name}`} onClick={() => setImFenster(o)}>
              {o.wiki && bilder[o.wiki] ? (
                <img src={bilder[o.wiki]} alt="" loading="lazy" />
              ) : (
                <span className="ohnebild">
                  <img src={SYMBOL[o.art]} alt="" width="40" height="40" />
                </span>
              )}
            </button>
            <button type="button" onClick={() => onOrt(o)}>
              <strong>{o.name}</strong>
              <small>{o.typ}</small>
            </button>
          </li>
        ))}
      </ul>
      {alle.length > gezeigt.length && (
        <button type="button" className="knopf" onClick={() => setSeiten(seiten + 1)}>
          Mehr zeigen
        </button>
      )}
      {imFenster && (
        <Infofenster
          key={imFenster.id}
          ort={imFenster}
          onZu={() => setImFenster(undefined)}
          onKarte={() => {
            setImFenster(undefined);
            onOrt(imFenster);
          }}
        />
      )}
      <p className="leise">Bilder: Wikimedia Commons, Urheber und Lizenz stehen beim Ort.</p>
    </section>
  );
}
