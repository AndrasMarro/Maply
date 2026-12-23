import { useEffect, useState } from "react";
import { ARTEN, type Ort } from "./orte";

/** Mit einer Kopie des Orts, damit ein Besuch auch bleibt, wenn der Ort aus den Quellen verschwindet. */
export type Besuch = { ort: Ort; datum: string };
export type Besuche = Record<string, Besuch>;

const SCHLUESSEL = "maply.besucht";

const gueltig = (b: Partial<Besuch> | null) =>
  typeof b?.datum === "string" &&
  typeof b.ort?.id === "string" &&
  Object.hasOwn(ARTEN, b.ort.art) &&
  Number.isFinite(b.ort.lon) &&
  Number.isFinite(b.ort.lat);

function lies(): Besuche {
  try {
    const g: Besuche = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "{}");
    return Object.fromEntries(Object.entries(g).filter(([, b]) => gueltig(b)));
  } catch {
    return {};
  }
}

/** Heute als JJJJ-MM-TT in der Zeitzone des Geräts */
export const heute = () => new Date().toLocaleDateString("sv");

/** «2026-12-23» wird zu «23.12.2026» */
export const alsDatum = (iso: string) => iso.split("-").reverse().map(Number).join(".");

/** Die besuchten Orte bleiben auf diesem Gerät. Ab Phase 4 kommt der Abgleich mit dem Konto dazu. */
export function useBesucht() {
  const [besuche, setBesuche] = useState(lies);
  const [ungesichert, setUngesichert] = useState(false);

  // Ein zweiter offener Tab soll den Stand nicht mit seinem alten überschreiben.
  useEffect(() => {
    const abgleich = (e: StorageEvent) => e.key === SCHLUESSEL && setBesuche(lies());
    window.addEventListener("storage", abgleich);
    return () => window.removeEventListener("storage", abgleich);
  }, []);

  const schalte = (ort: Ort) => {
    const { [ort.id]: schonDa, ...rest } = besuche;
    const neu = schonDa ? rest : { ...besuche, [ort.id]: { ort, datum: heute() } };
    setBesuche(neu);
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
      setUngesichert(false);
      // Bittet den Browser, die Daten bei Platzmangel nicht zu löschen.
      navigator.storage?.persist?.().catch(() => {});
    } catch (e) {
      console.error("Besuche", e);
      setUngesichert(true);
    }
  };
  return { besuche, schalte, ungesichert };
}
