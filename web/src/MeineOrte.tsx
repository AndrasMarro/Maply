import type { Besuche } from "./besucht";
import { ALLE, kantonName } from "./kantone";
import { LAENDER, type Land } from "./land";
import { ALLE_ARTEN, ARTEN, type Ort, SYMBOL } from "./orte";
import { alsDatum } from "./speicher";
import { kilometer, type Wanderung } from "./wanderungen";

type Props = {
  besuche: Besuche;
  /** Aufgenommene und abgehakte, wie im Spielstand */
  touren: Pick<Wanderung, "meter" | "auf" | "kantone">[];
  onOrt: (o: Ort) => void;
  onZeige: (orte: Ort[]) => void;
};

export function MeineOrte({ besuche, touren, onOrt, onZeige }: Props) {
  const summe = (was: "meter" | "auf") => touren.reduce((s, w) => s + w[was], 0);
  const kantone = new Set([...touren.flatMap((w) => w.kantone), ...Object.values(besuche).flatMap((b) => b.ort.kanton ?? [])]);
  const liste = Object.values(besuche).sort((a, b) => b.datum.localeCompare(a.datum));
  const arten = ALLE_ARTEN.map((art) => ({ art, n: liste.filter((b) => b.ort.art === art).length })).filter((a) => a.n);
  return (
    <section aria-labelledby="meine">
      <h2 id="meine">Da war ich schon</h2>
      {touren.length > 0 && (
        <p>
          <strong>{touren.length === 1 ? "1 Wanderung" : `${touren.length} Wanderungen`}</strong>, zusammen{" "}
          {kilometer(summe("meter"))} und {summe("auf")} m Aufstieg
        </p>
      )}
      {(Object.keys(ALLE) as Land[]).map((land) => {
        const da = Object.keys(ALLE[land]).filter((k) => kantone.has(k));
        return (
          da.length > 0 && (
            <p key={land}>
              <strong>
                {da.length} von {Object.keys(ALLE[land]).length} {LAENDER[land].regionen}n
              </strong>
              : {da.map(kantonName).sort().join(", ")}
            </p>
          )
        );
      })}
      {liste.length === 0 ? (
        <p>Öffne einen Ort und tippe auf «Hier war ich». Auf der Karte bekommt er einen grünen Haken.</p>
      ) : (
        <>
          <ul className="zaehler" aria-label="Besuchte Orte nach Art">
            {arten.map(({ art, n }) => (
              <li key={art} title={ARTEN[art].name}>
                <img src={SYMBOL[art]} alt={ARTEN[art].name} width="26" height="26" />
                {n}
              </li>
            ))}
          </ul>
          <details>
            <summary>{liste.length === 1 ? "1 Ort" : `Alle ${liste.length} Orte`}</summary>
            <ul className="liste">
              {liste.map(({ ort, datum }) => (
                <li key={ort.id}>
                  <button type="button" onClick={() => onOrt(ort)}>
                    <img src={SYMBOL[ort.art]} alt="" width="26" height="26" />
                    <span>
                      {ort.name ?? ort.typ}
                      <small>{alsDatum(datum)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
          <button type="button" className="knopf" onClick={() => onZeige(liste.map((b) => b.ort))}>
            Besuchte Orte auf der Karte zeigen
          </button>
        </>
      )}
    </section>
  );
}
