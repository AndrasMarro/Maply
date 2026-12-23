/**
 * Die rohen GPS-Punkte der laufenden Aufnahme. Sie liegen in IndexedDB, weil jeder Punkt sofort gesichert
 * wird und eine lange Tour Zehntausende davon hat. In der App schreibt sie der Dienst in eine Datei.
 */
import { allePunkte, APP, leerePunkte } from "./geraet";

/** Sekunden seit 1970, Länge, Breite, Genauigkeit in Metern, Höhe (NaN ohne Angabe), wie `clean_track` sie liest */
export type Fix = [zeit: number, lon: number, lat: number, genau: number, hoehe: number];

const LISTE = "spur";
let db: Promise<IDBDatabase> | undefined;

const oeffne = () =>
  (db ??= new Promise((fertig, fehler) => {
    const frage = indexedDB.open("maply", 1);
    frage.onupgradeneeded = () => frage.result.createObjectStore(LISTE, { autoIncrement: true });
    frage.onsuccess = () => fertig(frage.result);
    frage.onerror = () => fehler(frage.error);
  }));

async function tue<T>(modus: IDBTransactionMode, was: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const versuch = async () => {
    const vorgang = (await oeffne()).transaction(LISTE, modus);
    const frage = was(vorgang.objectStore(LISTE));
    return new Promise<T>((fertig, fehler) => {
      vorgang.oncomplete = () => fertig(frage.result);
      vorgang.onabort = () => fehler(vorgang.error);
    });
  };
  return versuch().catch(() => {
    // Das iPhone trennt die Verbindung manchmal, wenn die Seite im Hintergrund war.
    db = undefined;
    return versuch();
  });
}

export const sichere = (f: Fix) => tue("readwrite", (s) => s.add(f));
export const liesSpur = () => (APP ? allePunkte() : tue<Fix[]>("readonly", (s) => s.getAll()));
export const leereSpur = () => (APP ? leerePunkte() : tue("readwrite", (s) => s.clear()));
