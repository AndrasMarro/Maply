import { baueNetz, baueProgramm, type Farbe, ladeModell, liesGlb } from "./modelle";
import { type Einheit, SEITENFARBEN, type Verlauf } from "./verlauf";

/**
 * Die Zinnfiguren der Schlachten. Jede wird aus ihrem 3D-Modell einmal pro Blickrichtung gezeichnet und danach als Bild
 * aufs Feld gesetzt. So stehen Hunderte da, ohne dass ein Handy ruckelt.
 */
const RICHTUNGEN = 24;
/** Aus dieser Höhe schaut man auf die Figuren, ungefähr wie im Film auf die Karte. */
const BLICK = (46 * Math.PI) / 180;
/** Um so viel sind Abstände in die Tiefe auf dem Bild kürzer. */
export const TIEFE = Math.sin(BLICK);
/** Das Bild in Einheiten des Modells, die Figur steht `STAND` unter dem oberen Rand. */
export const BREIT = 13;
export const HOCH = 14;
export const STAND = 10;
const PIXEL = 12;

const MODELLE: Record<string, string> = { reiter: "reiter", geschuetz: "geschuetz", festung: "stadt", stab: "zelt", schiff: "schiff" };
/** Fussvolk trägt, was zu seiner Zeit und Seite passt, das steht im Verlauf. */
export const figurVon = (e: Einheit, v: Pick<Verlauf, "fussvolk">) =>
  e.figur ?? MODELLE[e.zeichen ?? (e.reiter ? "reiter" : "")] ?? v.fussvolk[e.seite];

const linear = (hex: string) =>
  [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as Farbe;
/** Unbemaltes Zinn: So steht da, wessen Stärke niemand kennt. */
const ZINN: Farbe = [0.6, 0.57, 0.5];

const dateien = new Map<string, Promise<void>>();
const daten = new Map<string, ArrayBuffer>();

/** Erst danach gibt `figur` ein Bild her. Fehlt ein Modell, bleibt es beim gezeichneten Zeichen. */
export const ladeFiguren = (namen: string[]) =>
  Promise.all(
    namen.map((name) => {
      if (!dateien.has(name)) {
        const laden = ladeModell(name).then((d) => void daten.set(name, d));
        laden.catch(() => dateien.delete(name));
        dateien.set(name, laden);
      }
      return dateien.get(name)!;
    }),
  );

type Atelier = { gl: WebGL2RenderingContext; programm: WebGLProgram; netze: Map<string, ReturnType<typeof baueNetz>> };
let atelier: Atelier | undefined;

function oeffneAtelier(): Atelier {
  if (atelier && !atelier.gl.isContextLost()) return atelier;
  const flaeche = document.createElement("canvas");
  flaeche.width = BREIT * PIXEL;
  flaeche.height = HOCH * PIXEL;
  const gl = flaeche.getContext("webgl2", { antialias: true });
  if (!gl) throw new Error("Figuren: WebGL2 fehlt");
  const programm = baueProgramm(gl);
  gl.useProgram(programm);
  gl.enable(gl.DEPTH_TEST);
  atelier = { gl, programm, netze: new Map() };
  return atelier;
}

function male(name: string, seite: number, winkel: number, bemalt: boolean) {
  const { gl, programm, netze } = oeffneAtelier();
  const art = `${name} ${seite} ${bemalt}`;
  if (!netze.has(art)) {
    const farbe = linear(SEITENFARBEN[seite]);
    const faerbe = (stoff: string, f: Farbe) => (stoff === "sockel" || (stoff === "seite" && bemalt) ? farbe : bemalt || stoff === "gras" ? f : ZINN);
    netze.set(art, baueNetz(gl, liesGlb(daten.get(name)!, faerbe)));
  }
  const netz = netze.get(art)!;
  const [b, h] = [2 / BREIT, 2 / HOCH];
  const [sin, cos] = [Math.sin(BLICK), Math.cos(BLICK)];
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // Ohne Fluchtpunkt: x bleibt, y wird zur Tiefe, z zeigt nach oben. Die Front der Modelle schaut nach Süden.
  // prettier-ignore
  gl.uniformMatrix4fv(gl.getUniformLocation(programm, "lage"), false, [
    b, 0, 0, 0,
    0, -sin * h, -cos * 0.05, 0,
    0, cos * h, -sin * 0.05, 0,
    0, 1 - STAND * h, 0, 1,
  ]);
  gl.uniform1f(gl.getUniformLocation(programm, "drehung"), winkel - Math.PI / 2);
  gl.bindVertexArray(netz.feld);
  gl.drawArrays(gl.TRIANGLES, 0, netz.ecken);

  const bild = document.createElement("canvas");
  bild.width = BREIT * PIXEL;
  bild.height = HOCH * PIXEL;
  const s = bild.getContext("2d")!;
  // Schlagschatten nach rechts hinten
  s.fillStyle = "rgb(45 33 19 / 0.28)";
  s.beginPath();
  s.ellipse((BREIT / 2 + 0.9) * PIXEL, (STAND - 0.1) * PIXEL, 3.5 * PIXEL, 2.3 * PIXEL, 0, 0, 7);
  s.fill();
  s.drawImage(gl.canvas, 0, 0);
  return bild;
}

const bilder = new Map<string, HTMLCanvasElement | null>();

/** Die Figur mit Blick nach `w` (auf dem Bildschirm) oder nichts, wenn sie nicht geladen ist oder das Gerät kein 3D kann */
export function figur(name: string, seite: number, w: number, bemalt = true): HTMLCanvasElement | undefined {
  if (!daten.has(name)) return;
  const winkel = Math.atan2(Math.sin(w) / TIEFE, Math.cos(w));
  const nummer = (Math.round((winkel / (2 * Math.PI)) * RICHTUNGEN) + RICHTUNGEN) % RICHTUNGEN;
  const schluessel = `${name} ${seite} ${bemalt} ${nummer}`;
  if (!bilder.has(schluessel)) {
    try {
      bilder.set(schluessel, male(name, seite, (nummer / RICHTUNGEN) * 2 * Math.PI, bemalt));
    } catch (e) {
      console.error("Figur", name, e);
      bilder.set(schluessel, null);
    }
  }
  return bilder.get(schluessel) ?? undefined;
}
