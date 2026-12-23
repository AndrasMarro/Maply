import { ARTEN, type Ort } from "./orte";
import { heute, useSpeicher } from "./speicher";

/** Mit einer Kopie des Orts, damit ein Besuch auch bleibt, wenn der Ort aus den Quellen verschwindet. */
export type Besuch = { ort: Ort; datum: string };
export type Besuche = Record<string, Besuch>;

export const istOrt = (o?: Ort) =>
  typeof o?.id === "string" && Object.hasOwn(ARTEN, o.art) && Number.isFinite(o.lon) && Number.isFinite(o.lat);

export function useBesucht() {
  const { werte, setze, ungesichert } = useSpeicher<Besuch>(
    "maply.besucht",
    (b) => typeof b.datum === "string" && istOrt(b.ort),
  );
  return {
    besuche: werte,
    schalte: (ort: Ort) => setze(ort.id, werte[ort.id] ? undefined : { ort, datum: heute() }),
    ungesichert,
  };
}
