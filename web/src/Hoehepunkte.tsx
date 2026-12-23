import { useMemo, useState } from "react";
import { marktzeit } from "./advent";
import { reiz } from "./ausflug";
import { useBilder } from "./fotos";
import { kantonName } from "./kantone";
import { Infofenster } from "./Infofenster";
import { ARTEN, type Ort, SYMBOL } from "./orte";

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
};

export function Hoehepunkte({ kanton, orte, onOrt }: Props) {
  const [imFenster, setImFenster] = useState<Ort>();
  const [seiten, setSeiten] = useState(1);
  const alle = useMemo(() => reihenfolge(orte.filter((o) => o.kanton === kanton)), [orte, kanton]);
  const gezeigt = alle.slice(0, seiten * PRO_SEITE);
  const maerkte = useMemo(
    () =>
      orte.flatMap((o) => {
        const zeit = o.art === "advent" && o.kanton === kanton && marktzeit(o.dauer);
        return zeit && !zeit.vorbei ? [{ o, wann: o.dauer ? zeit.text : o.typ }] : [];
      }),
    [orte, kanton],
  );
  const bilder = useBilder(gezeigt.flatMap((o) => o.wiki ?? []));
  return (
    <section aria-label={`Höhepunkte: ${kantonName(kanton)}`}>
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
      {maerkte.length > 0 && (
        <details>
          <summary>{maerkte.length === 1 ? "1 Christkindlmarkt" : `${maerkte.length} Christkindlmärkte`}</summary>
          <ul className="liste">
            {maerkte.map(({ o, wann }) => (
              <li key={o.id}>
                <button type="button" onClick={() => onOrt(o)}>
                  <img src={SYMBOL.advent} alt="" width="26" height="26" />
                  <span>
                    {o.name}
                    <small>{wann}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </details>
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
