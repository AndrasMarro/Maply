import { useEffect, useState } from "react";
import { APP, teile } from "./geraet";

/** Meldet im selben Tab: `detail` ist die Liste, die der Abgleich geändert hat, oder leer bei einer Änderung von Hand. */
export const GEAENDERT = "maply:geaendert";
const melde = (liste?: string) => window.dispatchEvent(new CustomEvent(GEAENDERT, { detail: liste }));

export function lies<T>(schluessel: string): Record<string, T> {
  try {
    const g = JSON.parse(localStorage.getItem(schluessel) ?? "{}");
    return g && typeof g === "object" ? g : {};
  } catch {
    return {};
  }
}

export const schreibe = (schluessel: string, werte: object) => localStorage.setItem(schluessel, JSON.stringify(werte));

/** Hier steht, wann welcher Eintrag geändert oder gelöscht wurde, solange das Konto davon nichts weiss. */
export const markenVon = (schluessel: string) => `${schluessel}.geaendert`;

/** Übernimmt, was aus dem Konto kommt. */
export function ersetze(schluessel: string, werte: object, marken: object) {
  const neu = JSON.stringify(werte) !== JSON.stringify(lies(schluessel));
  if (neu) schreibe(schluessel, werte);
  schreibe(markenVon(schluessel), marken);
  if (neu) melde(schluessel);
}

/**
 * Einträge nach Kennung, die auf diesem Gerät liegen. Mit Konto gleicht `abgleich.ts` sie ab.
 * `gueltig` hält Einträge fern, die diese Version nicht lesen kann. Im Speicher bleiben sie stehen.
 */
export function useSpeicher<T>(schluessel: string, gueltig: (wert: T) => boolean) {
  const lesbar = (alle: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(alle).filter(([, w]) => {
        try {
          return Boolean(w) && gueltig(w);
        } catch {
          return false;
        }
      }),
    );
  const [werte, setWerte] = useState(() => lesbar(lies(schluessel)));
  const [ungesichert, setUngesichert] = useState(false);

  // Ein zweiter offener Tab oder der Abgleich hat etwas geändert.
  useEffect(() => {
    const neu = () => setWerte(lesbar(lies(schluessel)));
    const andererTab = (e: StorageEvent) => e.key === schluessel && neu();
    const abgleich = (e: Event) => (e as CustomEvent).detail === schluessel && neu();
    window.addEventListener("storage", andererTab);
    window.addEventListener(GEAENDERT, abgleich);
    return () => {
      window.removeEventListener("storage", andererTab);
      window.removeEventListener(GEAENDERT, abgleich);
    };
  }, []);

  /** Ohne Wert wird der Eintrag gelöscht. */
  const setze = (id: string, wert?: T) => {
    // Speichert der Browser nichts, gilt der Stand auf dem Bildschirm.
    const alt = ungesichert ? werte : lies<T>(schluessel);
    const { [id]: _, ...rest } = alt;
    const neu = wert === undefined ? rest : { ...alt, [id]: wert };
    setWerte(lesbar(neu));
    try {
      schreibe(schluessel, neu);
      schreibe(markenVon(schluessel), { ...lies(markenVon(schluessel)), [id]: Date.now() });
      setUngesichert(false);
      melde();
      // Bittet den Browser, die Daten bei Platzmangel nicht zu löschen.
      navigator.storage?.persist?.().catch(() => {});
    } catch (e) {
      console.error(schluessel, e);
      setUngesichert(true);
    }
  };
  return { werte, setze, ungesichert };
}

export function ladeHerunter(inhalt: string, art: string, name: string) {
  if (APP) return void teile(name, art, inhalt).catch((e) => console.error("Teilen", e));
  const adresse = URL.createObjectURL(new Blob([inhalt], { type: art }));
  const link = document.createElement("a");
  link.href = adresse;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
}

/** Heute als JJJJ-MM-TT in der Zeitzone des Geräts */
export const heute = () => new Date().toLocaleDateString("sv");

/** «2026-12-23» wird zu «23.12.2026» */
export const alsDatum = (iso: string) => iso.split("-").reverse().map(Number).join(".");
