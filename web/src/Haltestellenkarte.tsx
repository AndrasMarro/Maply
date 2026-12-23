import { Anreise } from "./Anreise";
import { meter } from "./linie";
import { type Halt, HALTENAME, linienfarbe } from "./netz";
import { googleMaps, type Ort, SYMBOL } from "./orte";
import { distanz } from "./Ortskarte";
import { Zeichen } from "./Zeichen";
import { Zurueck } from "./Zurueck";

export const Linien = ({ namen }: { namen: string[] }) => (
  <span className="linien">
    {namen.map((n) => (
      <span key={n} style={{ background: linienfarbe(n) }}>
        {n}
      </span>
    ))}
  </span>
);

const istBus = (linie: string) => /[AB]$/.test(linie);

type Props = {
  halt: Halt;
  /** Was auf der Karte eingeschaltet ist und als Ausflugsziel taugt */
  orte: Ort[];
  onOrt: (o: Ort) => void;
  onZurueck: () => void;
  onUmgebung: () => void;
  onRoute: () => void;
};

/** Eine Station und was es rundherum zu sehen gibt */
export function Haltestellenkarte({ halt, orte, onOrt, onZurueck, onUmgebung, onRoute }: Props) {
  const nahe = orte
    .map((ort) => ({ ort, weit: meter([ort.lon, ort.lat], [halt.lon, halt.lat]) }))
    .filter((t) => t.ort.name && t.weit < 800)
    .sort((a, b) => Number(b.ort.tipp ?? 0) - Number(a.ort.tipp ?? 0) || (b.ort.rang ?? 0) - (a.ort.rang ?? 0) || a.weit - b.weit)
    .slice(0, 8);
  const busse = halt.linien.filter(istBus);
  return (
    <article className="ortskarte" aria-labelledby="halt-name" tabIndex={-1}>
      <Zurueck onClick={onZurueck} />
      <header>
        <div>
          <h2 id="halt-name">{halt.name}</h2>
          <p className="leise">{HALTENAME[halt.typ]}</p>
        </div>
      </header>
      <Linien namen={halt.linien.filter((l) => !istBus(l))} />
      {busse.length > 0 && <p className="leise">Bus: {busse.join(", ")}</p>}
      <div className="aktionen">
        <button type="button" onClick={onUmgebung}>
          <Zeichen name="karte" />
          Umgebung
        </button>
        <button type="button" onClick={onRoute}>
          <Zeichen name="planen" />
          Zur Route
        </button>
        <a href={googleMaps(halt)} target="_blank" rel="noopener">
          <Zeichen name="route" />
          Google Maps
        </a>
      </div>
      <section aria-labelledby="aussteigen">
        <h3 id="aussteigen">Hier aussteigen für</h3>
        {nahe.length === 0 && <p>Rund um diese Station kennt Maply nichts zu deiner Auswahl.</p>}
        <ul className="liste">
          {nahe.map(({ ort, weit }) => (
            <li key={ort.id}>
              <button type="button" onClick={() => onOrt(ort)}>
                <img src={SYMBOL[ort.art]} alt="" width="26" height="26" />
                <span>
                  {ort.name}
                  <small>{[ort.typ, ort.jahr].filter(Boolean).join(", ")}</small>
                </span>
                <span className="meter">{distanz(weit)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Anreise ziel={halt} />
      <p className="leise">Linien und Stationen: Stadt Wien – data.wien.gv.at, CC BY 4.0</p>
    </article>
  );
}
