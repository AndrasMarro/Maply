/**
 * Was nur die Handy-App kann: Aufnahme bei gesperrtem Bildschirm, Teilen-Menü, Zurück-Taste. Die Gegenstücke
 * stehen in src-tauri/gen/android/…/Geraet.kt. Im Browser ist APP falsch und nichts davon läuft.
 */
import { onBackButtonPress } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Fix } from "./spur";

export const APP = isTauri();
/** Seiten ausserhalb der Oberfläche öffnet die App im Browser. */
export const WEBSEITE = "https://andrasmarro.github.io/Maply/";

const rufe = <T = void>(befehl: string, was?: Record<string, unknown>) => invoke<T>(`plugin:geraet|${befehl}`, was);

/** Darf man beliebig oft rufen. Scheitert mit «erlaubnis», «ungenau» oder «aus». */
export const starteDienst = (beginn: number) => rufe("starte", { beginn });
export const beendeDienst = () => rufe("beende");
export const teile = (name: string, art: string, inhalt: string) => rufe("teile", { name, art, inhalt });

/** Bis hierher ist die Datei des Dienstes gelesen, in Bytes. */
let gelesen = 0;

/** Immer eins nach dem anderen, sonst käme derselbe Punkt zweimal. */
let vorher: Promise<unknown> = Promise.resolve();
function danach<T>(was: () => Promise<T>) {
  const jetzt = vorher.then(was);
  vorher = jetzt.catch(() => {});
  return jetzt;
}

/** Eine Zeile pro Punkt, siehe Aufnahmedienst.kt */
async function lies(): Promise<Fix[]> {
  const ab = gelesen;
  const { text } = await rufe<{ text: string }>("punkte", { ab });
  gelesen = ab + text.length;
  return text
    .split("\n")
    .map((zeile) => zeile.split(",").map(Number) as Fix)
    .filter((f) => f.length === 5 && f.slice(0, 4).every(Number.isFinite));
}
/** Was der Dienst seit dem letzten Mal aufgeschrieben hat */
export const neuePunkte = () => danach(lies);
export const allePunkte = () =>
  danach(() => {
    gelesen = 0;
    return lies();
  });
export const leerePunkte = () =>
  danach(async () => {
    await rufe("leere");
    gelesen = 0;
  });

/** Schliesst, was zuoberst offen ist. Ist nichts offen, legt sich Maply in den Hintergrund. */
function zurueck() {
  const fenster = document.querySelector<HTMLDialogElement>("dialog[open]");
  const knopf = document.querySelector<HTMLButtonElement>(".ortskarte > .textknopf:first-child");
  if (fenster) fenster.close();
  else if (knopf) knopf.click();
  else rufe("verlasse").catch((e) => console.error("Zurück", e));
}

export function richteAppEin() {
  onBackButtonPress(zurueck).catch((e) => console.error("Zurück-Taste", e));
  // Ohne das ginge die fremde Seite in der App auf und Maply wäre weg.
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (!link || link.origin === location.origin || !/^https?:$/.test(link.protocol)) return;
    e.preventDefault();
    rufe("oeffne", { adresse: link.href }).catch((f) => console.error("Link", f));
  });
}
