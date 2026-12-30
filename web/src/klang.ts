import { useSyncExternalStore } from "react";
import { klang } from "./core/core";
import { kern } from "./kern";

/** Die Klänge rechnet der Rust-Kern (crates/core/src/klang.rs). Sie brauchen kein Netz und gehören niemandem sonst. */

const SCHLUESSEL = "maply-ton";
/** Klänge begleiten, sie sollen niemanden erschrecken. */
const UEBLICH = 0.5;
let regler = lies();
/** Wohin der Ton zurückkehrt, wenn man ihn wieder einschaltet */
let zuletzt = regler || UEBLICH;
const hoerer = new Set<() => void>();
let kontext: AudioContext | undefined;
let summe: GainNode | undefined;
/** Fängt Spitzen ab, wenn mehrere Klänge zusammenfallen */
let presse: DynamicsCompressorNode | undefined;

function lies() {
  try {
    const wert = localStorage.getItem(SCHLUESSEL);
    // Früher gab es nur «an» und «aus».
    if (wert === "aus") return 0;
    const zahl = Number.parseFloat(wert ?? "");
    return zahl >= 0 && zahl <= 1 ? zahl : UEBLICH;
  } catch {
    return UEBLICH;
  }
}

/** Das Ohr empfindet den halben Pegel nicht als halb so laut, im Quadrat folgt der Regler dem Gehör besser. */
export const pegel = () => regler ** 2;

export function setzeLautstaerke(neu: number) {
  regler = neu;
  if (neu) zuletzt = neu;
  try {
    localStorage.setItem(SCHLUESSEL, String(neu));
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  if (summe) summe.gain.value = pegel();
  hoerer.forEach((h) => h());
}
export const schalteTon = () => setzeLautstaerke(regler ? 0 : zuletzt);

/** Stellung des Reglers von 0 bis 1. Alle Knöpfe und Regler zeigen dieselbe. */
export const useLautstaerke = () =>
  useSyncExternalStore(
    (h) => {
      hoerer.add(h);
      return () => hoerer.delete(h);
    },
    () => regler,
  );

/** Browser erlauben Ton erst nach einem Klick. Vorher bleibt alles still. */
function buehne() {
  if (!regler || typeof AudioContext === "undefined") return;
  if (!kontext) {
    kontext = new AudioContext();
    summe = kontext.createGain();
    summe.gain.value = pegel();
    presse = kontext.createDynamicsCompressor();
    // Der Regler sitzt hinter der Presse. Davor würde sie leise Klänge gleich wieder anheben.
    presse.connect(summe).connect(kontext.destination);
  }
  if (kontext.state === "suspended") {
    void kontext.resume();
    // Ohne Klick davor bleibt der Ton gesperrt. Dann soll sich nichts ansammeln.
    if (!navigator.userActivation?.hasBeenActive) return;
  }
  return { k: kontext, ziel: presse! };
}

type Name = "auftritt" | "signal" | "schluss" | "marsch" | "gefecht";
const gerechnet = new Map<string, AudioBuffer>();

/** `saat` wählt die Spielart. Einmal gerechnet, liegt ein Klang bereit. */
async function spiele(name: Name, saat = 0) {
  const b = buehne();
  if (!b) return;
  await kern;
  const schluessel = `${name} ${saat}`;
  let puffer = gerechnet.get(schluessel);
  if (!puffer) {
    const werte = klang(name, b.k.sampleRate, saat);
    const n = werte.length / 2;
    puffer = b.k.createBuffer(2, n, b.k.sampleRate);
    puffer.getChannelData(0).set(werte.subarray(0, n));
    puffer.getChannelData(1).set(werte.subarray(n));
    gerechnet.set(schluessel, puffer);
  }
  const quelle = b.k.createBufferSource();
  quelle.buffer = puffer;
  quelle.connect(b.ziel);
  quelle.start();
}

/** Auftritt eines Kantons: ein paar Töne Hackbrett. Die Nummer bestimmt Tonart und Figur. */
export const auftrittsklang = (nummer: number) => void spiele("auftritt", nummer);
/** Zwei Trommelschläge vor der Schlacht, an ihrem Schluss eine Glocke */
export const signal = (ende = false) => void spiele(ende ? "schluss" : "signal");
/** Eine Feldtrommel zieht vorbei. */
export const trommel = () => void spiele("marsch", Math.floor(Math.random() * 3));
/** Geschütze in der Ferne, dünnes Gewehrfeuer */
export const gefecht = () => void spiele("gefecht", 1 + Math.floor(Math.random() * 4));
