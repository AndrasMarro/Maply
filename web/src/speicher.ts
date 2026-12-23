import { useEffect, useState } from "react";

/**
 * Einträge nach Kennung, die auf diesem Gerät bleiben. Ab Phase 4 kommt der Abgleich mit dem Konto dazu.
 * `gueltig` hält Einträge fern, die diese Version nicht lesen kann.
 */
export function useSpeicher<T>(schluessel: string, gueltig: (wert: T) => boolean) {
  const lies = (): Record<string, T> => {
    try {
      const g: Record<string, T> = JSON.parse(localStorage.getItem(schluessel) ?? "{}");
      return Object.fromEntries(Object.entries(g).filter(([, w]) => w && gueltig(w)));
    } catch {
      return {};
    }
  };
  const [werte, setWerte] = useState(lies);
  const [ungesichert, setUngesichert] = useState(false);

  // Ein zweiter offener Tab soll den Stand nicht mit seinem alten überschreiben.
  useEffect(() => {
    const abgleich = (e: StorageEvent) => e.key === schluessel && setWerte(lies());
    window.addEventListener("storage", abgleich);
    return () => window.removeEventListener("storage", abgleich);
  }, []);

  /** Ohne Wert wird der Eintrag gelöscht. */
  const setze = (id: string, wert?: T) => {
    const { [id]: _, ...rest } = werte;
    const neu = wert === undefined ? rest : { ...werte, [id]: wert };
    setWerte(neu);
    try {
      localStorage.setItem(schluessel, JSON.stringify(neu));
      setUngesichert(false);
      // Bittet den Browser, die Daten bei Platzmangel nicht zu löschen.
      navigator.storage?.persist?.().catch(() => {});
    } catch (e) {
      console.error(schluessel, e);
      setUngesichert(true);
    }
  };
  return { werte, setze, ungesichert };
}

/** Heute als JJJJ-MM-TT in der Zeitzone des Geräts */
export const heute = () => new Date().toLocaleDateString("sv");

/** «2026-12-23» wird zu «23.12.2026» */
export const alsDatum = (iso: string) => iso.split("-").reverse().map(Number).join(".");
