import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibre } from "maplibre-gl";
import { landVon } from "./kantone";
import type { Art, Ort } from "./orte";

/** Ausserhalb von `web`, weil Blender dorthin baut (blender/build_models.py) */
const DATEIEN = import.meta.glob<string>("../../models/*.glb", { query: "?url", import: "default", eager: true });

/** Wirtschaften und Brunnen haben kein Modell, davon gibt es zu viele. */
const MODELL: Partial<Record<Art, string>> = {
  burg: "burg",
  ruine: "ruine",
  lost: "lost",
  denkmal: "denkmal",
  aussicht: "aussicht",
  huette: "berghuette",
  museum: "museum",
  kirche: "kirche",
  staat: "staat",
  erlebnis: "pavillon",
  natur: "see",
  ski: "skilift",
  advent: "marktstand",
  unterkunft: "gasthof",
  bunker: "bunker",
  sperre: "sperre",
  kriegsdenkmal: "kriegsdenkmal",
  schlacht: "schlachtfeld",
};
/** Hinter manchen Arten steckt Verschiedenes, da entscheidet der Typ. */
const NACH_TYP: Record<string, string> = {
  Kirche: "kirche",
  Kapelle: "kirche",
  Freizeitpark: "riesenrad",
  "Zoo oder Tierpark": "riesenrad",
  Rodelbahn: "riesenrad",
  Labyrinth: "riesenrad",
  Theater: "museum",
  Oper: "museum",
  "Bekanntes Gebäude": "museum",
  Markt: "marktstand",
  Gedenktafel: "tafel",
  Stolperstein: "tafel",
  Artilleriefort: "festung",
  Artilleriewerk: "festung",
  Artilleriebunker: "festung",
  "Geschützstellung": "festung",
};
/** Kleine Dinge bleiben klein, sonst drängen sie sich vor die Burgen. */
const GROESSE: Record<string, number> = { aussicht: 0.8, tafel: 0.7, pavillon: 0.88, bunker: 0.85, sperre: 0.8, festung: 0.95 };
const IN_OESTERREICH = "@at";
const modellVon = (o: Ort) => (o.name?.startsWith("Teufelsbrücke") ? "teufelsbruecke" : (NACH_TYP[o.typ] ?? MODELL[o.art]));
export const hatModell = (o: Ort) => modellVon(o) !== undefined;
const STEINMANN = "steinmaennchen";

/** Breite eines Modells in der Kartenmitte: auf der Übersicht klein, von nahe gross */
const breiteBei = (zoom: number) => 38 + 26 * Math.min(1, Math.max(0, (zoom - 7.5) / 4));
/** So breit sind alle Modelle in Blender. */
const EINHEITEN = 10;
/** Mehr Modelle gleichzeitig machen langsame Handys zäh und die Karte voll. */
const HOECHSTENS = 40;
/** So viele Orte prüft eine Auswahl, der Rest erscheint beim Näherkommen. */
const PRUEFE = 500;
const WACHSEN_MS = 350;

type Netz = { feld: WebGLVertexArrayObject; ecken: number };
export type Figur = { ort: Ort; gesammelt: boolean };
type Gestellt = Figur & { x: number; y: number; hoehe: number; seit: number };

/** Rot, Grün und Blau, linear wie in Blender */
export type Farbe = [number, number, number];
/** Zahlen pro Ecke: Punkt, Normale, Farbe */
export const JE_ECKE = 9;

const ZAHLEN = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const TEILE = { SCALAR: 1, VEC3: 3, VEC4: 4 };

/**
 * Liest eine GLB-Datei mit Punkten, Normalen, einer Farbe pro Teil und den Schatten in den Ecken. Mehr brauchen unsere
 * Modelle nicht. `faerbe` tauscht Farben nach dem Namen des Materials.
 */
export function liesGlb(datei: ArrayBuffer, faerbe = (_: string, farbe: Farbe) => farbe): Float32Array {
  const kopf = new DataView(datei);
  const laenge = kopf.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(datei, 20, laenge)));
  const start = 20 + laenge + 8;
  const zahlen = (nummer: number) => {
    const { bufferView, byteOffset = 0, count, componentType, type } = j.accessors[nummer];
    const ab = start + (j.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
    return new ZAHLEN[componentType as keyof typeof ZAHLEN](datei, ab, count * TEILE[type as keyof typeof TEILE]);
  };
  const ecken: number[] = [];
  for (const { primitives } of j.meshes) {
    for (const { attributes, indices, material } of primitives) {
      const [punkte, normalen, schatten] = [attributes.POSITION, attributes.NORMAL, attributes.COLOR_0].map(zahlen);
      const { name, pbrMetallicRoughness } = j.materials[material];
      const farbe = faerbe(name.replace("wm_", ""), pbrMetallicRoughness.baseColorFactor.slice(0, 3));
      const voll = schatten.BYTES_PER_ELEMENT === 1 ? 255 : 65_535;
      for (const i of zahlen(indices)) {
        // glTF: y zeigt nach oben und z nach Süden. Karte: y nach Süden, z nach oben.
        for (const v of [punkte, normalen]) ecken.push(v[3 * i], v[3 * i + 2], v[3 * i + 1]);
        for (const f of farbe) ecken.push(f * (schatten[4 * i] / voll));
      }
    }
  }
  return Float32Array.from(ecken);
}

export async function ladeModell(name: string): Promise<ArrayBuffer> {
  const r = await fetch(DATEIEN[`../../models/${name}.glb`]);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.arrayBuffer();
}

export function baueNetz(gl: WebGL2RenderingContext, ecken: Float32Array): Netz {
  const feld = gl.createVertexArray();
  gl.bindVertexArray(feld);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, ecken, gl.STATIC_DRAW);
  for (const i of [0, 1, 2]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, JE_ECKE * 4, i * 12);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return { feld, ecken: ecken.length / JE_ECKE };
}

/** An der Hütte weht ein Schweizerkreuz. In Österreich wird aus seinen beiden Balken ein Streifen über die ganze Breite. */
function hisseOesterreich(ecken: Float32Array) {
  const [mitteX, mitteY, mitteZ] = [-2.72, 1.7, 3.85];
  for (let i = 0; i < ecken.length; i += JE_ECKE) {
    const [x, y, z] = [ecken[i] - mitteX, ecken[i + 1] - mitteY, ecken[i + 2] - mitteZ];
    const weiss = ecken[i + 7] > ecken[i + 6] / 2;
    if (!weiss || Math.abs(x) > 0.5 || Math.abs(y) > 0.06 || Math.abs(z) > 0.5) continue;
    ecken[i] = mitteX + Math.sign(x) * 0.65;
    ecken[i + 2] = mitteZ + Math.sign(z) * 0.217;
  }
}

const ECKEN = `#version 300 es
layout(location = 0) in vec3 punkt;
layout(location = 1) in vec3 normale;
layout(location = 2) in vec3 farbe;
uniform mat4 lage;
uniform float blass;
uniform float drehung;
out vec3 ton;
void main() {
  mat2 d = mat2(cos(drehung), sin(drehung), -sin(drehung), cos(drehung));
  vec3 n = vec3(d * normale.xy, normale.z);
  // Kühler Himmel von oben, warmes Licht vom Boden, dazu die Sonne von links vorne
  vec3 licht = mix(vec3(0.56, 0.52, 0.48), vec3(0.74, 0.78, 0.84), 0.5 + 0.5 * n.z);
  licht += vec3(0.44, 0.40, 0.32) * max(dot(n, normalize(vec3(-0.5, 0.42, 0.76))), 0.0);
  ton = pow(farbe, vec3(1.0 / 2.2)) * licht;
  ton = mix(ton, vec3(0.86, 0.89, 0.91) * licht, blass);
  gl_Position = lage * vec4(d * punkt.xy, punkt.z, 1.0);
}`;
const PIXELFARBE = `#version 300 es
precision mediump float;
in vec3 ton;
out vec4 farbe;
void main() { farbe = vec4(min(ton, 1.0), 1.0); }`;

export function baueProgramm(gl: WebGL2RenderingContext) {
  const programm = gl.createProgram();
  for (const [art, text] of [[gl.VERTEX_SHADER, ECKEN], [gl.FRAGMENT_SHADER, PIXELFARBE]] as const) {
    const teil = gl.createShader(art)!;
    gl.shaderSource(teil, text);
    gl.compileShader(teil);
    gl.attachShader(programm, teil);
  }
  gl.linkProgram(programm);
  if (!gl.getProgramParameter(programm, gl.LINK_STATUS)) throw new Error(`Modelle: ${gl.getProgramInfoLog(programm)}`);
  return programm;
}

const weltX = (lon: number) => (lon + 180) / 360;
const weltY = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;

/** Stellt Modelle auf das Gelände, immer gleich gross auf dem Bildschirm und nie übereinander. */
export class Modelle implements CustomLayerInterface {
  readonly id = "spiel-modelle";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;
  private karte!: MapLibre;
  private gl!: WebGL2RenderingContext;
  private programm!: WebGLProgram;
  private netze = new Map<string, Netz | "laedt" | "fehler">();
  private figuren: Figur[] = [];
  private gestellt: Gestellt[] = [];
  private takt = 0;
  private ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** `onAuswahl` meldet, welche Orte gerade ein Modell haben. */
  constructor(private onAuswahl: (orte: Figur[]) => void) {}

  onAdd(karte: MapLibre, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.karte = karte;
    this.gl = gl as WebGL2RenderingContext;
    this.programm = baueProgramm(this.gl);
    karte.on("move", this.bald);
    karte.on("idle", this.waehle);
  }

  onRemove() {
    this.karte.off("move", this.bald);
    this.karte.off("idle", this.waehle);
    clearTimeout(this.takt);
    this.gl.deleteProgram(this.programm);
    for (const n of this.netze.values()) if (typeof n === "object") this.gl.deleteVertexArray(n.feld);
    this.netze.clear();
  }

  /** In der Reihenfolge, in der sie Platz bekommen */
  setze(figuren: Figur[]) {
    this.figuren = figuren;
    if (this.karte) this.waehle();
  }

  /** Das vorderste Modell unter dem Finger */
  trifft({ x, y }: { x: number; y: number }): Ort | undefined {
    const breit = breiteBei(this.karte.getZoom());
    return this.gestellt
      .map(({ ort }) => ({ ort, p: this.karte.project([ort.lon, ort.lat]) }))
      .filter(({ p }) => Math.abs(p.x - x) < breit / 2 && y > p.y - breit * 0.8 && y < p.y + breit * 0.3)
      .sort((a, b) => b.p.y - a.p.y)[0]?.ort;
  }

  private bald = () => {
    this.takt ||= window.setTimeout(() => {
      this.takt = 0;
      this.waehle();
    }, 180);
  };

  private waehle = () => {
    const { karte } = this;
    const { clientWidth: breite, clientHeight: hoch } = karte.getContainer();
    const breit = breiteBei(karte.getZoom());
    const grenzen = karte.getBounds();
    const alt = new Map(this.gestellt.map((g) => [g.ort.id, g]));
    const jetzt = performance.now();
    const plaetze: { x: number; y: number }[] = [];
    const neu: Gestellt[] = [];
    let geprueft = 0;
    for (const f of this.figuren) {
      const { ort } = f;
      if (!grenzen.contains([ort.lon, ort.lat])) continue;
      if (neu.length >= HOECHSTENS || ++geprueft > PRUEFE) break;
      const p = karte.project([ort.lon, ort.lat]);
      if (p.x < -20 || p.y < -20 || p.x > breite + 20 || p.y > hoch + breit) continue;
      // Was schon steht, darf etwas enger stehen bleiben. Sonst flackert die Auswahl beim Schieben.
      const eng = alt.has(ort.id) ? 0.85 : 1;
      if (plaetze.some((q) => Math.abs(q.x - p.x) < (breit + 26) * eng && Math.abs(q.y - p.y) < (breit + 14) * eng)) continue;
      if (this.verdeckt(ort, p)) continue;
      plaetze.push(p);
      neu.push({
        ...f,
        x: weltX(ort.lon),
        y: weltY(ort.lat),
        hoehe: karte.queryTerrainElevation([ort.lon, ort.lat]) ?? 0,
        seit: alt.get(ort.id)?.seit ?? jetzt,
      });
    }
    const gleich =
      neu.length === alt.size &&
      neu.every((g) => {
        const a = alt.get(g.ort.id);
        return a && a.gesammelt === g.gesammelt && Math.abs(a.hoehe - g.hoehe) < 1;
      });
    if (gleich) return;
    this.gestellt = neu;
    this.onAuswahl(neu);
    karte.triggerRepaint();
  };

  /** Steht ein Berg davor, trifft der Blick auf den Ort eine andere Stelle. */
  private verdeckt({ lon, lat }: Ort, p: { x: number; y: number }) {
    if (!this.karte.getTerrain()) return false;
    const { lng, lat: breite } = this.karte.unproject([p.x, p.y]);
    const q = this.karte.project([lng, breite]);
    const gradProPixel = 360 / (512 * 2 ** this.karte.getZoom());
    return Math.hypot(q.x - p.x, q.y - p.y) > 25 || Math.hypot(lng - lon, breite - lat) > gradProPixel * 60;
  }

  private netz(name: string): Netz | undefined {
    const da = this.netze.get(name);
    if (da) return typeof da === "object" ? da : undefined;
    this.netze.set(name, "laedt");
    ladeModell(name.replace(IN_OESTERREICH, ""))
      .then((datei) => {
        if (this.netze.get(name) !== "laedt") return;
        const ecken = liesGlb(datei);
        if (name.endsWith(IN_OESTERREICH)) hisseOesterreich(ecken);
        this.netze.set(name, baueNetz(this.gl, ecken));
        this.karte.triggerRepaint();
      })
      .catch((e) => {
        console.error("Modell", name, e);
        this.netze.set(name, "fehler");
      });
    return undefined;
  }

  render(_: WebGLRenderingContext | WebGL2RenderingContext, { defaultProjectionData }: CustomRenderMethodInput) {
    const { gl, karte, programm } = this;
    const m = defaultProjectionData.mainMatrix;
    const einheit = breiteBei(karte.getZoom()) / EINHEITEN / (512 * 2 ** karte.getZoom());
    // Die Karte rechnet Höhen überall mit dem Massstab der Kartenmitte um.
    const meter = 1 / (40_075_016.7 * Math.cos((karte.getCenter().lat * Math.PI) / 180));
    const jetzt = performance.now();
    let waechst = false;

    gl.useProgram(programm);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    // Ob ein Berg davor steht, ist schon geprüft. So steckt kein Modell halb im Hang.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const [lage, blass] = [gl.getUniformLocation(programm, "lage"), gl.getUniformLocation(programm, "blass")];

    const zeichne = (name: string, x: number, y: number, z: number, s: number) => {
      const netz = this.netz(name);
      if (!netz) return;
      const l = new Float32Array(16);
      for (let i = 0; i < 4; i++) {
        l[i] = m[i] * s;
        l[4 + i] = m[4 + i] * s;
        l[8 + i] = m[8 + i] * s;
        l[12 + i] = m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
      }
      gl.uniformMatrix4fv(lage, false, l);
      gl.bindVertexArray(netz.feld);
      gl.drawArrays(gl.TRIANGLES, 0, netz.ecken);
    };
    for (const { ort, gesammelt, x, y, hoehe, seit } of this.gestellt) {
      const t = this.ruhig ? 1 : Math.min(1, (jetzt - seit) / WACHSEN_MS);
      if (t < 1) waechst = true;
      // Schiesst leicht über das Ziel hinaus und federt zurück
      const s = einheit * (1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
      gl.uniform1f(blass, gesammelt ? 0 : 0.22);
      const modell = modellVon(ort)!;
      const fahne = modell === "berghuette" && landVon(ort.kanton) === "at" ? IN_OESTERREICH : "";
      zeichne(modell + fahne, x, y, hoehe * meter, s * (GROESSE[modell] ?? 1));
      if (gesammelt) zeichne(STEINMANN, x + 5.2 * s, y + 4 * s, hoehe * meter, s * 0.5);
    }
    gl.bindVertexArray(null);
    if (waechst) karte.triggerRepaint();
  }
}
