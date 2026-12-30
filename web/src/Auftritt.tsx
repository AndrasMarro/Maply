import { type CSSProperties, useEffect, useMemo, useRef } from "react";
import { AUFTRITTE } from "./auftritte";
import { Fahnen } from "./Fahnen";
import { useBilder } from "./fotos";
import { reihenfolge } from "./Hoehepunkte";
import { ALLE, type KantonFlaeche, kantonName, landVon, umriss } from "./kantone";
import { auftrittsklang } from "./klang";
import { Lautstaerke } from "./Lautstaerke";
import { LAENDER } from "./land";
import type { Art, Ort } from "./orte";
import { Ortsbild } from "./Ortsbild";
import { lies, schreibe } from "./speicher";
import { useEbene } from "./stapel";
import type { Wanderung } from "./wanderungen";
import { Zeichen } from "./Zeichen";

const GESEHEN = "maply.auftritte";
export const warDa = (kanton: string) => Boolean(lies(GESEHEN)[kanton]);

/** Wie oft jeder Kanton vorkommt */
function zaehle(alle: string[], kantone: (string | undefined)[]) {
  const zahl = Object.fromEntries(alle.map((k) => [k, 0]));
  for (const k of kantone) if (k && k in zahl) zahl[k]++;
  return zahl;
}

/** Die Balken messen sich am stärksten Kanton oder Bundesland. */
function kraefte(kanton: string, orte: Ort[], routen: Wanderung[]) {
  const alle = Object.keys(ALLE[landVon(kanton)!]);
  const mit = (...arten: Art[]) => zaehle(alle, orte.filter((o) => arten.includes(o.art)).map((o) => o.kanton));
  const tabellen: Record<string, Record<string, number>> = {
    "Burgen und Ruinen": mit("burg", "ruine"),
    Museen: mit("museum"),
    Aussichtspunkte: mit("aussicht"),
    Wanderungen: zaehle(alle, routen.flatMap((w) => w.kantone)),
    "Höchster Punkt": Object.fromEntries(alle.map((k) => [k, AUFTRITTE[k].hoehe])),
  };
  return Object.entries(tabellen).map(([name, tabelle]) => {
    const wert = tabelle[kanton];
    const werte = Object.values(tabelle);
    return { name, wert, von: alle.length, anteil: wert / Math.max(...werte, 1), platz: 1 + werte.filter((w) => w > wert).length };
  });
}

/** Breite des längsten Worts, gemessen in Schriftgrössen: Jeder Rechner hat eine andere fette Schrift. */
function wortbreite(name: string) {
  const stift = document.createElement("canvas").getContext("2d")!;
  stift.font = `italic 900 100px ${getComputedStyle(document.body).fontFamily}`;
  return Math.max(...name.toUpperCase().split(/(?<=-)| /).map((w) => stift.measureText(w).width / 100), 2.6);
}

type Props = {
  kanton: string;
  flaeche?: KantonFlaeche;
  /** Leer, solange die Orte noch laden */
  orte: Ort[];
  routen: Wanderung[];
  onOrt: (o: Ort) => void;
  onZu: () => void;
};

/** Ein Kanton oder Bundesland stellt sich vor wie eine Figur in einem Kampfspiel. */
export function Auftritt({ kanton, flaeche, orte, routen, onOrt, onZu }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const los = useRef<HTMLButtonElement>(null);
  useEbene(true, () => dialog.current?.close());
  useEffect(() => {
    dialog.current?.showModal();
    auftrittsklang(Object.values(ALLE).flatMap((l) => Object.keys(l)).indexOf(kanton));
    los.current?.focus({ preventScroll: true });
    dialog.current?.scrollTo(0, 0);
    try {
      schreibe(GESEHEN, { ...lies(GESEHEN), [kanton]: true });
    } catch {
      // Ohne Speicher kommt der Auftritt beim nächsten Mal wieder.
    }
  }, []);

  const { farben, spruch, hauptort, gipfel } = AUFTRITTE[kanton];
  const asse = useMemo(
    () => reihenfolge(orte.filter((o) => o.kanton === kanton)).filter((o) => o.bild || o.wiki).slice(0, 3),
    [orte, kanton],
  );
  const werte = useMemo(() => kraefte(kanton, orte, routen), [kanton, orte, routen]);
  const form = useMemo(() => flaeche && umriss(flaeche), [flaeche]);
  const [titelbild] = Object.values(useBilder(asse.slice(0, 1), 960));
  const bilder = useBilder(asse);
  const name = kantonName(kanton);
  const breite = useMemo(() => wortbreite(name), [name]);

  return (
    <dialog
      ref={dialog}
      className="auftritt"
      aria-labelledby="auftritt-name"
      style={{ "--grund": farben[0], "--balken": farben[1], "--breite": breite } as CSSProperties}
      onClose={onZu}
    >
      <div className="buehne">
        <span className="kuerzel" aria-hidden="true">
          {kanton}
        </span>
        {form && (
          <svg className="figur" viewBox={`-4 -4 ${form.breite + 8} ${form.hoehe + 8}`} aria-hidden="true">
            <clipPath id="figur">
              <path d={form.d} clipRule="evenodd" />
            </clipPath>
            <path className="schatten" d={form.d} fillRule="evenodd" />
            <path className="koerper" d={form.d} fillRule="evenodd" />
            {titelbild && (
              <image
                href={titelbild}
                width={form.breite}
                height={form.hoehe}
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#figur)"
              />
            )}
            <path className="kante" d={form.d} />
          </svg>
        )}
        <header>
          <p className="ansage">Auftritt für</p>
          <h2 id="auftritt-name">{name}</h2>
          <p className="spruch">{spruch}</p>
          {hauptort !== name && <p className="steckbrief">Hauptort {hauptort}</p>}
        </header>
        <Fahnen kanton={kanton} />
        {orte.length > 0 && (
          <dl className="kraefte">
            {werte.map(({ name, wert, von, anteil, platz }) => (
              <div key={name} style={{ "--anteil": anteil } as CSSProperties}>
                <dt>
                  {name}
                  {name === "Höchster Punkt" && (
                    <strong className="berg">
                      <Zeichen name="berg" gross={18} />
                      {gipfel}
                    </strong>
                  )}
                </dt>
                <dd>
                  <strong>{name === "Höchster Punkt" ? `${wert} m` : wert}</strong>
                  {von > 1 && <small>{platz === 1 ? "Nummer 1" : `Platz ${platz} von ${von}`}</small>}
                </dd>
                <i aria-hidden="true" />
              </div>
            ))}
          </dl>
        )}
        {asse.length > 0 && (
          <ul className="asse" aria-label="Höhepunkte">
            {asse.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onOrt(o)}>
                  <Ortsbild ort={o} quelle={bilder[o.id]} />
                  <strong>{o.name}</strong>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="los" ref={los} onClick={() => dialog.current?.close()}>
          {`${LAENDER[landVon(kanton)!].region} entdecken`}
        </button>
        <Lautstaerke />
        <button type="button" className="rund zu" aria-label="Auftritt schliessen" onClick={() => dialog.current?.close()}>
          <Zeichen name="zu" />
        </button>
      </div>
    </dialog>
  );
}
