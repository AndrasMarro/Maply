import { LAENDER, type Land } from "./land";

const geladen = new Map<string, Promise<unknown>>();

/** Eine der erzeugten Dateien eines Landes, jede nur einmal. Nach einem Fehler ist ein neuer Versuch möglich. */
export function ladeDatei<T>(land: Land, name: string, danach: (daten: T) => T = (d) => d): Promise<T> {
  const pfad = `${LAENDER[land].ordner}${name}`;
  let laden = geladen.get(pfad) as Promise<T> | undefined;
  if (!laden) {
    laden = fetch(`${import.meta.env.BASE_URL}daten/${pfad}.json`)
      .then((r): Promise<T> => {
        if (!r.ok) throw new Error(`${pfad}: HTTP ${r.status}`);
        return r.json();
      })
      .then(danach);
    laden.catch(() => geladen.delete(pfad));
    geladen.set(pfad, laden);
  }
  return laden;
}

export type Punkt = [lon: number, lat: number];

/** Gegenstück zu `kodiere` in `crates/data/src/linie.rs` («Encoded Polyline») */
export function dekodiere(text: string, stellen = 5): Punkt[] {
  const punkte: Punkt[] = [];
  let i = 0;
  let lon = 0;
  let lat = 0;
  const schritt = () => {
    let wert = 0;
    let bit = 0;
    let z: number;
    do {
      z = text.charCodeAt(i++) - 63;
      wert |= (z & 31) << bit;
      bit += 5;
    } while (z >= 32);
    return wert & 1 ? ~(wert >> 1) : wert >> 1;
  };
  while (i < text.length) {
    lat += schritt();
    lon += schritt();
    punkte.push([lon / 10 ** stellen, lat / 10 ** stellen]);
  }
  return punkte;
}
