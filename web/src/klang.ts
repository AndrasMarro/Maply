import { useSyncExternalStore } from "react";

/** Klänge aus dem Rechner statt aus Dateien: Sie brauchen kein Netz und gehören niemandem sonst. */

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
let rauschen: AudioBuffer | undefined;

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
    rauschen = kontext.createBuffer(1, kontext.sampleRate * 2, kontext.sampleRate);
    const werte = rauschen.getChannelData(0);
    for (let i = 0; i < werte.length; i++) werte[i] = Math.random() * 2 - 1;
  }
  if (kontext.state === "suspended") {
    void kontext.resume();
    // Ohne Klick davor bleibt der Ton gesperrt. Dann soll sich nichts ansammeln.
    if (!navigator.userActivation?.hasBeenActive) return;
  }
  return { k: kontext, ziel: presse!, jetzt: kontext.currentTime + 0.02 };
}

type Buehne = NonNullable<ReturnType<typeof buehne>>;

/** Rauschen durch einen Filter, der von `von` nach `nach` Hertz gleitet */
function zisch({ k, ziel }: Buehne, wann: number, dauer: number, laut: number, art: BiquadFilterType, von: number, nach: number, anlauf = 0.004) {
  const [quelle, filter, huelle] = [k.createBufferSource(), k.createBiquadFilter(), k.createGain()];
  quelle.buffer = rauschen!;
  quelle.loop = true;
  filter.type = art;
  filter.frequency.setValueAtTime(von, wann);
  filter.frequency.exponentialRampToValueAtTime(nach, wann + dauer);
  huelle.gain.setValueAtTime(0.0001, wann);
  huelle.gain.exponentialRampToValueAtTime(laut, wann + anlauf);
  huelle.gain.exponentialRampToValueAtTime(0.0001, wann + dauer);
  quelle.connect(filter).connect(huelle).connect(ziel);
  quelle.start(wann, Math.random());
  quelle.stop(wann + dauer + 0.05);
}

function ton({ k, ziel }: Buehne, wann: number, dauer: number, laut: number, art: OscillatorType, von: number, nach = von, anlauf = 0.004) {
  const [quelle, filter, huelle] = [k.createOscillator(), k.createBiquadFilter(), k.createGain()];
  quelle.type = art;
  quelle.frequency.setValueAtTime(von, wann);
  quelle.frequency.exponentialRampToValueAtTime(nach, wann + dauer);
  filter.type = "lowpass";
  filter.frequency.value = art === "sine" ? 20_000 : 2600;
  huelle.gain.setValueAtTime(0.0001, wann);
  huelle.gain.exponentialRampToValueAtTime(laut, wann + anlauf);
  huelle.gain.setValueAtTime(laut, wann + Math.max(anlauf, dauer * 0.45));
  huelle.gain.exponentialRampToValueAtTime(0.0001, wann + dauer);
  quelle.connect(filter).connect(huelle).connect(ziel);
  quelle.start(wann);
  quelle.stop(wann + dauer + 0.05);
}

/** Bläser: zwei leicht verstimmte Töne übereinander */
const blaeser = (b: Buehne, wann: number, dauer: number, hertz: number, laut = 0.11) => {
  ton(b, wann, dauer, laut, "sawtooth", hertz, hertz, 0.025);
  ton(b, wann, dauer, laut * 0.7, "sawtooth", hertz * 1.006, hertz * 1.006, 0.03);
};
const schlag = (b: Buehne, wann: number, laut: number) => {
  ton(b, wann, 0.38, laut, "sine", 150, 42);
  zisch(b, wann, 0.12, laut * 0.35, "lowpass", 900, 120);
};

/** Auftritt eines Kantons: heranrauschen, einschlagen, Fanfare */
export function auftrittsklang() {
  const b = buehne();
  if (!b) return;
  zisch(b, b.jetzt, 0.42, 0.4, "bandpass", 260, 4200, 0.34);
  schlag(b, b.jetzt + 0.42, 0.95);
  zisch(b, b.jetzt + 0.42, 1.3, 0.22, "highpass", 5200, 2600);
  [392, 523.25, 659.25].forEach((h, i) => blaeser(b, b.jetzt + 0.55 + i * 0.12, 0.16, h));
  for (const h of [523.25, 659.25, 783.99]) blaeser(b, b.jetzt + 0.92, 0.95, h, 0.08);
}

/** Kurz vor der Schlacht, länger an ihrem Schluss */
export function signal(ende = false) {
  const b = buehne();
  if (!b) return;
  (ende ? [392, 392, 523.25, 783.99] : [392, 523.25]).forEach((h, i) => blaeser(b, b.jetzt + i * 0.17, i === (ende ? 3 : 1) ? 0.8 : 0.16, h));
}

/** Ein Takt Marschtrommel */
export function trommel() {
  const b = buehne();
  if (!b) return;
  [0, 0.25, 0.5, 0.625, 0.75].forEach((s, i) => {
    zisch(b, b.jetzt + s, 0.09, i ? 0.1 : 0.17, "bandpass", 1900, 1300);
    ton(b, b.jetzt + s, 0.1, i ? 0.1 : 0.2, "sine", 190, 120);
  });
}

/** Geschütz in der Ferne und ein paar Gewehrschüsse */
export function gefecht() {
  const b = buehne();
  if (!b) return;
  const wann = b.jetzt + Math.random() * 0.25;
  ton(b, wann, 0.9, 0.55, "sine", 88, 30);
  zisch(b, wann, 1.1, 0.5, "lowpass", 700, 70);
  for (let i = 0; i < 4; i++) zisch(b, b.jetzt + Math.random() * 0.8, 0.07, 0.07 + Math.random() * 0.08, "bandpass", 2600, 900);
}
