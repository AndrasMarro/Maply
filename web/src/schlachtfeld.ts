import type { Map as MapLibre } from "maplibre-gl";
import { maleFahne } from "./banner";
import { BREIT, figur, HOCH, STAND, TIEFE } from "./figuren";
import type { Punkt } from "./laden";
import { type Anlage, type Einheit, fortschritt, truppenPfad, type Zug } from "./verlauf";

/** Was gerade auf dem Feld steht. Alles ist aus dem Stand berechnet, darum steht bei «Pause» auch der Rauch still. */
export type Szene = {
  /** Zeit im Schritt: 0 bis 1 Bewegung, danach steht alles still */
  t: number;
  /** Ungefähr Sekunden, für Rauch und Feuer */
  uhr: number;
  truppen: { zug: Zug; einheit: Einheit; figur: string; mann?: number; weicht: number }[];
  kaempfe: { name: string; punkt: Punkt; wann: number }[];
  anlagen: Anlage[];
  /** So viele Menschen steht ein Block */
  block: number;
  /** Fuhr schon jemand Pulver mit? Sonst kracht und raucht nichts. */
  pulver: boolean;
  /** So viele Pixel verdeckt unten das Pult des Films */
  verdeckt: number;
  ende: boolean;
};

type Ort = { x: number; y: number; w: number };
type Feld = { x: number; y: number; b: number; h: number };

const SCHRIFT = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const PAPIER = "rgb(251 244 226 / 0.95)";
const TINTE = "#2d2113";
/** So hoch ragen die Figuren über ihren Standplatz. */
const KOPF = 18;

export const zahlText = (n: number) => n.toLocaleString("de-CH");
/** «≈ 24’000 Mann», «112 Geschütze» oder nichts bei einem Stab */
export const staerkeText = (e: Einheit, mann = e.mann) =>
  e.zahl ?? (mann ? `≈ ${zahlText(mann)} Mann` : e.zeichen === "stab" ? "" : "Stärke unbekannt");

/** Diese Figuren schiessen nicht mit Pulver. */
const STRICH = {
  hag: ["#54301c", 2.4, "#54301c", 5, 5],
  bruecke: ["#fffaf0", 9, "#54301c", 4, 5],
  letzi: ["#7a2f1d", 7, "#fffaf0", 3.5, 8],
} as const;

export const BLANK = ["spiesser", "ritter", "bogenschuetze"];
/** So lange tobt ein Gefecht, gemessen in Schrittzeit */
const VOR = 0.08;
const NACH = 0.35;

const klemme = (x: number, von = 0, bis = 1) => Math.min(bis, Math.max(von, x));
const sanft = (x: number) => klemme(x) ** 2 * (3 - 2 * klemme(x));
/** Immer dieselbe «zufällige» Zahl zwischen 0 und 1 */
const wuerfel = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const rest = (x: number) => x - Math.floor(x);

/** Ein Weg in Bildpunkten, auf dem man nach Strecke fragen kann, auch vor dem Anfang */
class Spur {
  readonly bis: number[] = [0];
  constructor(readonly p: { x: number; y: number }[]) {
    for (let i = 1; i < p.length; i++) this.bis.push(this.bis[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
  }
  get laenge() {
    return this.bis[this.bis.length - 1];
  }
  bei(weit: number): Ort {
    const { p, bis } = this;
    if (p.length < 2) return { ...p[0], w: Number.NaN };
    let i = bis.findIndex((b, n) => n > 0 && b >= weit);
    if (i < 0) i = p.length - 1;
    const [a, b] = [p[i - 1], p[i]];
    const l = bis[i] - bis[i - 1] || 1;
    const s = Math.min(1, (weit - bis[i - 1]) / l);
    return { x: a.x + s * (b.x - a.x), y: a.y + s * (b.y - a.y), w: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  /** Die Richtung, geglättet über ein Stück Weg, damit die Truppen in Kurven nicht zucken */
  richtung(weit: number, fenster: number) {
    const [a, b] = [this.bei(Math.max(0, weit - fenster)), this.bei(Math.min(this.laenge, weit + fenster))];
    return Math.hypot(b.x - a.x, b.y - a.y) < 0.5 ? this.bei(weit).w : Math.atan2(b.y - a.y, b.x - a.x);
  }
}

const dreh = (von: number, nach: number, s: number) => von + s * Math.atan2(Math.sin(nach - von), Math.cos(nach - von));

export function legeFeld(karte: MapLibre) {
  const flaeche = document.createElement("canvas");
  flaeche.className = "schlachtfeld";
  flaeche.setAttribute("aria-hidden", "true");
  karte.getCanvasContainer().after(flaeche);
  const s = flaeche.getContext("2d")!;
  let szene: Szene | undefined;
  /** Die Figuren sind geladen, oder es bleibt bei den gezeichneten Zeichen. */
  let bereit = false;
  /** Massstab der Zeichen: am Handy kleiner, im Vollbild grösser */
  let g = 1;
  /** Hier steht schon Schrift */
  let schilder: Feld[] = [];
  /** Wo das Schild jeder Truppe zuletzt stand */
  const plaetze = new Map<string, string>();
  const pfade = new Map<string, Path2D>();
  const zeichen = (e: Einheit) => {
    const d = truppenPfad(e);
    if (!pfade.has(d)) pfade.set(d, new Path2D(d));
    return pfade.get(d)!;
  };
  const schraffur = new Map<string, CanvasPattern>();
  const muster = (farbe: string) => {
    if (!schraffur.has(farbe)) {
      const k = document.createElement("canvas");
      k.width = k.height = 6;
      const m = k.getContext("2d")!;
      m.fillStyle = "#fdf8ea";
      m.fillRect(0, 0, 6, 6);
      m.strokeStyle = farbe;
      m.lineWidth = 1.8;
      for (const x of [-6, 0, 6]) {
        m.moveTo(x, 6);
        m.lineTo(x + 6, 0);
      }
      m.stroke();
      schraffur.set(farbe, s.createPattern(k, "repeat")!);
    }
    return schraffur.get(farbe)!;
  };

  /** Breiter Pfeil, der nach vorne wächst. Der Rand ist gestrichelt, wo der Weg geschätzt ist. */
  function pfeil(spur: Spur, zug: Zug, weit: number) {
    const spitze = 20 * g;
    if (spur.laenge < spitze * 1.6) return;
    const hals = spur.laenge - spitze;
    const breite = (l: number) => (2.5 + 5 * (l / spur.laenge)) * g;
    const rand = (seite: number, von: number, bis: number) => {
      const punkte: { x: number; y: number; fest: boolean }[] = [];
      const lege = (l: number, i: number) => {
        const o = spur.bei(l);
        const w = spur.richtung(l, 6 * g) + (seite * Math.PI) / 2;
        punkte.push({ x: o.x + Math.cos(w) * breite(l), y: o.y + Math.sin(w) * breite(l), fest: zug.fest[i] });
      };
      lege(von, 1);
      spur.bis.forEach((l, i) => l > von + 1 && l < bis - 1 && lege(l, i));
      lege(bis, spur.bis.findIndex((l) => l >= bis));
      return punkte;
    };
    const kopf = () => {
      const o = spur.bei(hals);
      const e = spur.bei(spur.laenge);
      const w = Math.atan2(e.y - o.y, e.x - o.x);
      const fluegel = (seite: number) => [o.x + Math.cos(w + (seite * Math.PI) / 2) * 14 * g, o.y + Math.sin(w + (seite * Math.PI) / 2) * 14 * g] as const;
      return [fluegel(1), [e.x, e.y] as const, fluegel(-1)];
    };
    const koerper = (bis: number, mitKopf: boolean) => {
      const form = new Path2D();
      const [r, l] = [rand(1, 0, bis), rand(-1, 0, bis).reverse()];
      r.forEach((p, i) => (i ? form.lineTo(p.x, p.y) : form.moveTo(p.x, p.y)));
      if (mitKopf) for (const [x, y] of kopf()) form.lineTo(x, y);
      for (const p of l) form.lineTo(p.x, p.y);
      form.closePath();
      return form;
    };
    s.fillStyle = zug.farbe;
    s.globalAlpha = 0.2;
    s.fill(koerper(hals, true));
    if (weit > 3) {
      s.globalAlpha = 0.5;
      s.fill(koerper(Math.min(weit, hals), weit >= spur.laenge - 1));
    }
    s.globalAlpha = 0.85;
    s.strokeStyle = zug.farbe;
    s.lineWidth = 1.4 * g;
    for (const seite of [1, -1]) {
      const p = rand(seite, 0, hals);
      for (const fest of [true, false]) {
        s.setLineDash(fest ? [] : [5 * g, 4 * g]);
        s.beginPath();
        for (let i = 1; i < p.length; i++) {
          if (Boolean(p[i].fest) !== fest) continue;
          if (i === 1 || Boolean(p[i - 1].fest) !== fest) s.moveTo(p[i - 1].x, p[i - 1].y);
          s.lineTo(p[i].x, p[i].y);
        }
        s.stroke();
      }
    }
    s.setLineDash([]);
    s.beginPath();
    const p = [rand(1, 0, hals).at(-1)!, rand(-1, 0, hals).at(-1)!];
    s.moveTo(p[0].x, p[0].y);
    for (const [x, y] of kopf()) s.lineTo(x, y);
    s.lineTo(p[1].x, p[1].y);
    s.stroke();
    s.globalAlpha = 1;
  }

  /** Eine Zinnfigur mit Blick nach `w`, `gross` ist die Breite einer Einheit des Modells */
  function stelleAuf(platz: Ort, art: string, seite: number, bekannt: boolean, gross: number) {
    const bild = figur(art, seite, platz.w, bekannt);
    if (bild) s.drawImage(bild, platz.x - (BREIT / 2) * gross, platz.y - STAND * gross, BREIT * gross, HOCH * gross);
    return Boolean(bild);
  }

  /** Ein Block von oben, falls das Gerät keine Figuren zeigen kann */
  function baustein({ x, y, w }: Ort, e: Einheit, farbe: string, bekannt: boolean) {
    const [b, h] = [14 * g, 8.5 * g];
    s.save();
    s.translate(x, y);
    s.rotate(w + Math.PI / 2);
    s.fillStyle = bekannt ? farbe : muster(farbe);
    s.strokeStyle = bekannt ? "#fffaf0" : farbe;
    s.lineWidth = 1.1 * g;
    s.fillRect(-b / 2, -h / 2, b, h);
    // Reiter tragen wie auf alten Schlachtplänen eine Diagonale mit heller Hälfte.
    if (e.reiter) {
      s.beginPath();
      s.moveTo(-b / 2, h / 2);
      s.lineTo(b / 2, -h / 2);
      s.lineTo(b / 2, h / 2);
      s.closePath();
      s.fillStyle = "#fffaf0";
      s.fill();
      s.strokeStyle = farbe;
    }
    s.strokeRect(-b / 2, -h / 2, b, h);
    s.restore();
  }

  function siegel({ x, y }: { x: number; y: number }, e: Einheit, farbe: string, gross: number, w = 0) {
    s.save();
    s.translate(x, y);
    if (e.zeichen !== "geschuetz") {
      s.beginPath();
      s.arc(0, 0, gross * 0.68, 0, 7);
      s.fillStyle = farbe;
      s.fill();
      s.lineWidth = 2 * g;
      s.strokeStyle = "#fffaf0";
      s.stroke();
    }
    // Geschütze zeigen im Bild nach links oder rechts, je nachdem, wo der Gegner steht.
    s.scale((Math.cos(w) < 0 && e.zeichen === "geschuetz" ? -1 : 1) * (gross / 24), gross / 24);
    s.translate(-12, -12);
    if (e.zeichen === "geschuetz") {
      s.lineWidth = 3;
      s.strokeStyle = "#fffaf0";
      s.stroke(zeichen(e));
    }
    s.fillStyle = e.zeichen === "geschuetz" ? farbe : "#fffaf0";
    s.fill(zeichen(e), "evenodd");
    s.restore();
  }

  function rauch(x: number, y: number, r: number, deckkraft: number, staub = false) {
    const v = s.createRadialGradient(x, y, 0, x, y, r);
    const [hell, dunkel] = staub ? ["214 190 146", "176 148 102"] : ["244 240 230", "205 197 182"];
    v.addColorStop(0, `rgb(${hell} / ${deckkraft})`);
    v.addColorStop(0.6, `rgb(${dunkel} / ${deckkraft * 0.7})`);
    v.addColorStop(1, `rgb(${dunkel} / 0)`);
    s.fillStyle = v;
    s.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function blitz(x: number, y: number, r: number) {
    const v = s.createRadialGradient(x, y, 0, x, y, r);
    v.addColorStop(0, "#fffbe0");
    v.addColorStop(0.35, "#ffd23f");
    v.addColorStop(0.7, "rgb(240 110 20 / 0.7)");
    v.addColorStop(1, "rgb(240 110 20 / 0)");
    s.fillStyle = v;
    s.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  /** Wo Klingen aufeinandertreffen, blitzt der Stahl. */
  function funke(x: number, y: number, r: number) {
    s.beginPath();
    for (let i = 0; i < 8; i++) {
      const [w, weit] = [(i * Math.PI) / 4, i % 2 ? r * 0.28 : r];
      s.lineTo(x + Math.cos(w) * weit, y + Math.sin(w) * weit);
    }
    s.closePath();
    s.fillStyle = "#fffdf0";
    s.fill();
    s.lineWidth = 0.7 * g;
    s.strokeStyle = "rgb(122 47 29 / 0.8)";
    s.stroke();
  }

  /** Mauern, Gräben, Palisaden und Brücken im Stil alter Festungspläne */
  function anlage({ art, name, punkte }: Anlage) {
    const p = punkte.map((q) => karte.project(q));
    if (art === "ort") {
      schrift(name!, p[0].x, p[0].y, `italic ${15 * g}px ${SCHRIFT}`, "#4d5a2c");
      const b = s.measureText(name!).width;
      return void schilder.push({ x: p[0].x - b / 2, y: p[0].y - 9 * g, b, h: 18 * g });
    }
    const spur = new Spur(p);
    if (spur.laenge < 26) return;
    s.lineJoin = "round";
    s.strokeStyle = "#54301c";
    if (art === "mauer") {
      const m = { x: p.reduce((a, q) => a + q.x, 0) / p.length, y: p.reduce((a, q) => a + q.y, 0) / p.length };
      const vor = Math.max(4, spur.laenge / 48);
      const ring = new Path2D();
      p.forEach((q, i) => {
        // Jede Ecke ist eine Bastion: zwei Flanken und eine Spitze nach aussen.
        const [a, b] = [p.at(i - 1)!, p[(i + 1) % p.length]];
        const nach = (z: { x: number; y: number }, weit: number) => {
          const l = Math.hypot(z.x - q.x, z.y - q.y) || 1;
          return { x: q.x + ((z.x - q.x) / l) * weit, y: q.y + ((z.y - q.y) / l) * weit };
        };
        const aus = (z: { x: number; y: number }, weit: number) => {
          const l = Math.hypot(q.x - m.x, q.y - m.y) || 1;
          return { x: z.x + ((q.x - m.x) / l) * weit, y: z.y + ((q.y - m.y) / l) * weit };
        };
        const ecken = [nach(a, vor), aus(nach(a, vor * 1.25), vor * 0.75), aus(q, vor * 1.7), aus(nach(b, vor * 1.25), vor * 0.75), nach(b, vor)];
        ecken.forEach((e, j) => (i || j ? ring.lineTo(e.x, e.y) : ring.moveTo(e.x, e.y)));
      });
      ring.closePath();
      s.fillStyle = "rgb(178 84 58 / 0.22)";
      s.fill(ring);
      s.strokeStyle = "#fffaf0";
      s.lineWidth = 5 * g;
      s.stroke(ring);
      s.strokeStyle = "#7a2f1d";
      s.lineWidth = 2.6 * g;
      s.stroke(ring);
    } else if (art === "graben") {
      const zacken = Math.round(spur.laenge / (9 * g));
      s.beginPath();
      for (let i = 0; i <= zacken; i++) {
        const o = spur.bei((i / zacken) * spur.laenge);
        const weit = i && i < zacken ? (i % 2 ? 1 : -1) * 4 * g : 0;
        s.lineTo(o.x - Math.sin(o.w) * weit, o.y + Math.cos(o.w) * weit);
      }
      s.strokeStyle = "#fffaf0";
      s.lineWidth = 4.5 * g;
      s.stroke();
      s.strokeStyle = "#54301c";
      s.lineWidth = 2.2 * g;
      s.stroke();
    } else {
      // Die Linie, ihre Breite, die Querstriche, deren halbe Länge und Abstand
      const [linie, dick, quer, halb, abstand] = STRICH[art as keyof typeof STRICH];
      const breite = halb * g;
      s.beginPath();
      p.forEach((q) => s.lineTo(q.x, q.y));
      s.strokeStyle = linie;
      s.lineWidth = dick * g;
      s.stroke();
      s.strokeStyle = quer;
      s.lineWidth = 1.7 * g;
      s.beginPath();
      for (let l = 0; l <= spur.laenge; l += abstand * g) {
        const o = spur.bei(l);
        const [dx, dy] = [-Math.sin(o.w) * breite, Math.cos(o.w) * breite];
        s.moveTo(o.x - dx, o.y - dy);
        s.lineTo(o.x + dx, o.y + dy);
      }
      s.stroke();
    }
    if (!name) return;
    // Unter der untersten Ecke stört der Name am wenigsten.
    const unten = p.reduce((a, q) => (q.y > a.y ? q : a));
    schrift(name, unten.x, unten.y + 17 * g, `italic ${13 * g}px ${SCHRIFT}`, "#54301c");
    const b = s.measureText(name).width;
    schilder.push({ x: unten.x - b / 2, y: unten.y + 9 * g, b, h: 16 * g });
  }

  function schrift(text: string, x: number, y: number, art: string, farbe = TINTE) {
    s.font = art;
    s.textAlign = "center";
    s.textBaseline = "middle";
    s.lineJoin = "round";
    s.lineWidth = 3.5 * g;
    s.strokeStyle = "rgb(251 244 226 / 0.9)";
    s.strokeText(text, x, y);
    s.fillStyle = farbe;
    s.fillText(text, x, y);
  }

  /** Name und Stärke auf einem Zettel */
  function zettel(feld: Feld, zeilen: string[], farbe: string, blass: boolean) {
    const { x, y, b, h } = feld;
    s.globalAlpha = blass ? 0.62 : 1;
    s.shadowColor = "rgb(45 33 19 / 0.4)";
    s.shadowBlur = 5;
    s.shadowOffsetY = 2;
    s.fillStyle = PAPIER;
    s.fillRect(x, y, b, h);
    s.shadowColor = "transparent";
    s.fillStyle = farbe;
    s.fillRect(x, y, 4 * g, h);
    s.strokeStyle = "rgb(45 33 19 / 0.55)";
    s.lineWidth = 0.8;
    s.strokeRect(x, y, b, h);
    s.textAlign = "left";
    s.textBaseline = "middle";
    s.fillStyle = TINTE;
    zeilen.forEach((text, i) => {
      s.font = i ? `${11.5 * g}px ${SCHRIFT}` : `700 ${13.5 * g}px ${SCHRIFT}`;
      s.fillText(text, x + 9 * g, y + (11 + i * 14.5) * g);
    });
    s.globalAlpha = 1;
  }

  function zeichne() {
    const { clientWidth: breit, clientHeight: hoch } = flaeche;
    if (!szene || !breit) return;
    const dichte = Math.min(window.devicePixelRatio, 2);
    if (flaeche.width !== Math.round(breit * dichte) || flaeche.height !== Math.round(hoch * dichte)) {
      flaeche.width = Math.round(breit * dichte);
      flaeche.height = Math.round(hoch * dichte);
    }
    s.setTransform(dichte, 0, 0, dichte, 0, 0);
    s.clearRect(0, 0, breit, hoch);
    g = klemme(Math.min(breit, hoch * 1.3) / 820, 0.74, 1.5);
    const { t, uhr, truppen, kaempfe, anlagen, block, pulver, verdeckt, ende } = szene;

    // Im Film sind Titel und Legende im Weg, dort sucht sich ein Schild einen anderen Platz.
    const { left, top } = flaeche.getBoundingClientRect();
    schilder = Array.from(document.querySelectorAll(".kino > :is(header, aside)"), (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left - left, y: r.top - top, b: r.width, h: r.height };
    });
    for (const a of anlagen) anlage(a);

    const orte = kaempfe.map((k) => ({ ...k, ...karte.project(k.punkt), tobt: t >= k.wann - VOR && t < k.wann + NACH && !ende }));

    // Jeder Verband in Reihen, so gross wie er war
    const verbaende = truppen.map(({ zug, einheit, figur: art, mann, weicht }) => {
      const symbol = einheit.zeichen;
      const einzeln = Boolean(symbol && symbol !== "geschuetz");
      const zahl = einheit.bloecke ?? (mann ? Math.max(1, Math.round(mann / block)) : 5);
      const anzahl = einzeln ? 1 : symbol ? Math.min(zahl, 8) : zahl;
      // Mit Spiess und Halbarte kämpfte man in tiefen Vierecken, mit Gewehren in langen Linien.
      const tiefe = Math.sqrt(anzahl) * (BLANK.includes(art) ? 0.85 : 0.5);
      const reihen = anzahl > 5 && !symbol ? Math.max(2, BLANK.includes(art) ? Math.round(tiefe) : Math.ceil(tiefe)) : 1;
      const [bx, by] = einzeln ? [34, 26] : symbol ? [25, 22] : art === "reiter" || art === "ritter" ? [21, 23] : [18.5, 16.5];
      const spur = new Spur(zug.linie.map((p) => karte.project(p)));
      return { zug, einheit, art, mann, weicht, symbol, einzeln, anzahl, reihen, spalten: Math.ceil(anzahl / reihen), bx, by, spur, zieht: spur.laenge > 12 * g };
    });
    // Wird es eng, rücken alle Figuren gleich viel zusammen. So bleibt der Vergleich der Stärken richtig.
    const braucht = verbaende.reduce((summe, v) => summe + v.anzahl * v.bx * v.by * g * g, 0);
    const f = g * klemme(Math.sqrt((0.13 * breit * (hoch - verdeckt)) / braucht), 0.62, 1);

    /** Wo alle zur Zeit `wann` stehen und wohin sie schauen */
    const aufstellung = (wann: number) => {
      const lagen = verbaende.map((v) => {
        const x = fortschritt(v.zug, wann);
        const weit = x * v.spur.laenge;
        // In Marsch hintereinander, vor dem Halt schwenkt die Kolonne zur Linie ein.
        const linie = v.zieht ? Math.max(sanft(1 - x / 0.14), sanft((x - 0.74) / 0.26)) : 1;
        return { x, weit, linie, ort: v.spur.bei(weit), dx: 0, dy: 0, front: 0, rx: 0, ry: 0, flucht: sanft((wann - v.weicht) / 0.45) };
      });
      const stelle = (l: (typeof lagen)[number]) => ({ x: l.ort.x + l.dx, y: l.ort.y + l.dy });
      const schaue = () =>
        lagen.forEach((l, i) => {
          const v = verbaende[i];
          const hier = stelle(l);
          const weite = (n: number) => Math.hypot(stelle(lagen[n]).x - hier.x, stelle(lagen[n]).y - hier.y);
          const [gegner] = verbaende.flatMap((a, n) => (a.einheit.seite === v.einheit.seite ? [] : [n])).sort((a, b) => weite(a) - weite(b));
          const ziel = gegner === undefined ? { x: hier.x, y: hier.y - 1 } : stelle(lagen[gegner]);
          const zumGegner = Math.atan2(ziel.y - hier.y, ziel.x - hier.x);
          l.front = v.zieht ? dreh(v.spur.richtung(l.weit, 14 * g), zumGegner, sanft((l.x - 0.8) / 0.2) * (l.flucht ? 0 : 1)) : zumGegner;
          const [b, h] = [(v.spalten * v.bx * f * l.linie) / 2, (v.reihen * v.by * f) / 2];
          l.rx = Math.max(13 * f, Math.abs(Math.sin(l.front)) * b + Math.abs(Math.cos(l.front)) * h);
          l.ry = Math.max(11 * f, (Math.abs(Math.cos(l.front)) * b + Math.abs(Math.sin(l.front)) * h) * TIEFE);
        });
      schaue();
      // Verbände, die sich auf der Karte überdecken, machen einander Platz. Wer steht, weicht weniger.
      for (let runde = 0; runde < 30; runde++) {
        for (let i = 0; i < lagen.length; i++) {
          for (let j = i + 1; j < lagen.length; j++) {
            const [a, b] = [lagen[i], lagen[j]];
            const [breite, tiefe] = [a.rx + b.rx + 5 * f, a.ry + b.ry + 9 * f];
            const dx = b.ort.x + b.dx - a.ort.x - a.dx + (j - i) * 0.4;
            const dy = b.ort.y + b.dy - a.ort.y - a.dy + 0.4;
            const naehe = Math.hypot(dx / breite, dy / tiefe);
            if (naehe >= 1) continue;
            const schub = (1 - naehe) * 0.5;
            const traege = (n: number) => (verbaende[n].einzeln ? 0.1 : verbaende[n].zieht ? 1 : 0.45);
            const anteil = traege(i) / (traege(i) + traege(j));
            const [ux, uy] = [(dx / naehe) * schub, (dy / naehe) * schub];
            a.dx -= ux * anteil;
            a.dy -= uy * anteil;
            b.dx += ux * (1 - anteil);
            b.dy += uy * (1 - anteil);
          }
        }
      }
      schaue();
      return lagen.map((l) => ({ ...l, ort: { ...l.ort, ...stelle(l) } }));
    };
    const lagen = aufstellung(t);
    /** Wer fällt, bleibt liegen, wo er im Gefecht stand. */
    const imGefecht = kaempfe.map((k) => (t > k.wann ? aufstellung(k.wann + 0.12) : undefined));

    /** Der Platz einer Figur im Verband */
    const platzVon = (nummer: number, i: number, { ort, front, linie, weit, dx, dy, flucht }: (typeof lagen)[number]): Ort => {
      const { spalten, reihen, anzahl, spur, bx, by, einzeln, symbol } = verbaende[nummer];
      if (einzeln) return { ...ort, w: symbol === "schiff" ? front : Math.PI / 2 };
      const [spalte, reihe] = [i % spalten, Math.floor(i / spalten)];
      const inReihe = Math.min(spalten, anzahl - reihe * spalten);
      const n = nummer * 97 + i;
      // Nicht wie mit dem Lineal: Jede Figur steht ein wenig daneben.
      const quer = (spalte - (inReihe - 1) / 2) * bx * f + (wuerfel(n + 0.1) - 0.5) * 3 * f;
      const tief = (reihe - (reihen - 1) / 2) * by * f + (wuerfel(n + 0.2) - 0.5) * 3 * f;
      const a = { x: ort.x - Math.sin(front) * quer - Math.cos(front) * tief, y: ort.y + (Math.cos(front) * quer - Math.sin(front) * tief) * TIEFE };
      /** So viele gehen auf dem Marsch nebeneinander */
      const kolonne = anzahl > 8 ? 4 : 2;
      const weg = spur.p.length > 1 ? spur.bei(weit - Math.floor(i / kolonne) * by * 1.15 * f) : { x: ort.x - dx, y: ort.y - dy, w: front };
      const seitlich = ((i % kolonne) - (kolonne - 1) / 2) * bx * f;
      const m = { x: weg.x + dx - Math.sin(weg.w) * seitlich, y: weg.y + dy + Math.cos(weg.w) * seitlich * TIEFE };
      const streu = flucht * (14 + 24 * wuerfel(n)) * f;
      const wohin = wuerfel(n + 0.5) * 2 * Math.PI;
      return {
        x: m.x + linie * (a.x - m.x) + Math.cos(wohin) * streu,
        y: m.y + linie * (a.y - m.y) + Math.sin(wohin) * streu,
        w: dreh(weg.w, front, linie) + flucht * (wuerfel(n + 0.7) - 0.5) * 2.4,
      };
    };

    for (const { spur, zug } of verbaende) pfeil(spur, zug, fortschritt(zug, t) * spur.laenge);

    const koerper: Feld[] = [];
    const figuren: { y: number; blass: number; male: () => void }[] = [];
    const feuer: (() => void)[] = [];
    const beschriftung: { ziel: Ort; hoehe: number; zeilen: string[]; farbe: string; unten: boolean; blass: boolean }[] = [];
    for (const [nummer, verband] of verbaende.entries()) {
      const { zug, einheit, art, mann, symbol, einzeln, anzahl, reihen, spalten, bx, by, spur, zieht, weicht } = verband;
      const lage = lagen[nummer];
      const { ort, front, x, weit, linie, flucht, rx, ry } = lage;
      const { farbe } = zug;
      const bekannt = einzeln || mann !== undefined || einheit.zahl !== undefined;
      const blass = 1 - 0.45 * flucht;
      const blank = BLANK.includes(art);
      const beritten = art === "reiter" || art === "ritter";
      /** Das Gefecht, in dem der Verband steckt */
      const nummerK = orte.findIndex((k, n) => {
        const da = imGefecht[n]?.[nummer].ort ?? ort;
        return (k.tobt || t > k.wann) && Math.hypot(k.x - da.x, k.y - da.y) < 120 * g + Math.max(rx, ry) / 2;
      });
      const kampf = orte[nummerK];
      /** 0 steht, 1 ist volles Tempo */
      const tempo = zieht && x > 0 && x < 1 ? 4 * x * (1 - x) : 0;
      const feind = lagen.filter((_, n) => verbaende[n].einheit.seite !== einheit.seite).sort((a, b) => Math.hypot(a.ort.x - ort.x, a.ort.y - ort.y) - Math.hypot(b.ort.x - ort.x, b.ort.y - ort.y))[0];

      // Die Grundfläche hält den Verband zusammen, der dicke Strich ist die Front.
      if (!einzeln && linie > 0.5 && flucht < 0.5) {
        const [b, h] = [(spalten * bx * f) / 2 + 3 * f, (reihen * by * f) / 2 + 3 * f];
        const ecke = (quer: number, tief: number) =>
          [ort.x - Math.sin(front) * quer - Math.cos(front) * tief, ort.y + (Math.cos(front) * quer - Math.sin(front) * tief) * TIEFE] as const;
        s.globalAlpha = (linie - 0.5) * 2 * (1 - 2 * flucht);
        s.beginPath();
        for (const e of [ecke(-b, -h), ecke(b, -h), ecke(b, h), ecke(-b, h)]) s.lineTo(...e);
        s.closePath();
        s.fillStyle = `${farbe}2e`;
        s.fill();
        s.beginPath();
        s.moveTo(...ecke(-b, -h));
        s.lineTo(...ecke(b, -h));
        s.lineCap = "round";
        s.lineWidth = 3 * f;
        s.strokeStyle = farbe;
        s.stroke();
        s.globalAlpha = 1;
      }

      // Wer schnell unterwegs ist, zieht Staub hinter sich her.
      if (tempo > 0.15 && !einzeln) {
        const laenge = Math.ceil(anzahl / (anzahl > 8 ? 4 : 2)) * by * f;
        for (let n = 0; n < (beritten ? 7 : 3); n++) {
          const alter = rest(uhr * 0.45 + n / (beritten ? 7 : 3));
          const o = spur.bei(Math.max(0, weit - laenge * (0.5 + 0.5 * wuerfel(n)) - alter * 26 * f));
          rauch(o.x + lage.dx + (wuerfel(n + nummer) - 0.5) * 22 * f, o.y + lage.dy - alter * 7 * f, (5 + 13 * alter) * f, 0.5 * tempo * (1 - alter), true);
        }
      }

      for (let i = 0; i < anzahl; i++) {
        const n = nummer * 97 + i;
        const platz = platzVon(nummer, i, lage);
        const reihe = Math.floor(i / spalten);
        // Beim Verlierer liegt nach dem Gefecht jede vierte Figur, beim Sieger bleibt es bei einzelnen.
        const faellt = kampf && !symbol && wuerfel(n + 0.9) < (weicht < Infinity ? 0.26 : 0.07) && t > kampf.wann + 0.05 + 0.3 * wuerfel(n + 0.6);
        if (faellt) {
          const da = platzVon(nummer, i, imGefecht[nummerK]?.[nummer] ?? lage);
          const kippt = klemme((t - kampf.wann - 0.05 - 0.3 * wuerfel(n + 0.6)) / 0.05);
          const male = () => {
            s.save();
            s.translate(da.x, da.y);
            s.rotate((wuerfel(n + 0.8) < 0.5 ? -1 : 1) * 1.45 * kippt);
            if (!stelleAuf({ x: 0, y: 0, w: da.w }, art, einheit.seite, bekannt, 3.7 * f)) baustein({ x: 0, y: 0, w: da.w }, einheit, farbe, bekannt);
            s.restore();
          };
          // Gefallene liegen unter allen, die noch stehen.
          figuren.push({ y: da.y - 1e4, blass: 1 - 0.4 * kippt, male });
          continue;
        }
        const haelt = kampf?.tobt && !flucht;
        // Fussvolk wippt im Schritt, Pferde springen im Galopp.
        const sprung = einzeln || symbol ? 0 : Math.abs(Math.sin(Math.PI * (uhr * (beritten ? 1.4 : 1.9) + wuerfel(n)))) * (beritten ? 4.5 : 2) * f * Math.min(1, tempo * 1.6 + flucht * (t < 1 ? 1 : 0));
        // Im Nahkampf stösst die vorderste Reihe vor und weicht wieder.
        const stoss = haelt && blank && art !== "bogenschuetze" && reihe === 0 ? Math.max(0, Math.sin(uhr * 3.2 + wuerfel(n) * 7)) ** 2 * 7 * f : 0;
        const steht: Ort = { x: platz.x + Math.cos(front) * stoss, y: platz.y + Math.sin(front) * stoss * TIEFE - sprung, w: platz.w };
        const male = () => {
          if (stelleAuf(steht, art, einheit.seite, bekannt, (einzeln ? 5 : 4) * f)) return;
          if (symbol) siegel(steht, einheit, farbe, (einzeln ? 27 : 20) * f, front);
          else baustein(steht, einheit, farbe, bekannt);
        };
        figuren.push({ y: platz.y, blass, male });
        if (!haelt || reihe > 0 || einzeln) continue;
        const takt = rest(uhr * 0.55 + wuerfel(n + 0.3));
        if (art === "bogenschuetze") {
          // Pfeile fliegen im Bogen hinüber.
          if (takt > 0.6 || !feind) continue;
          const auf = (q: number) => [platz.x + (feind.ort.x - platz.x) * q, platz.y - 12 * f + (feind.ort.y - platz.y) * q - Math.sin(q * Math.PI) * 34 * f] as const;
          feuer.push(() => {
            s.beginPath();
            s.moveTo(...auf(takt / 0.6));
            s.lineTo(...auf(Math.min(1, takt / 0.6 + 0.09)));
            s.lineWidth = 1.3 * f;
            s.strokeStyle = TINTE;
            s.stroke();
          });
        } else if (blank) {
          if (stoss > 5.5 * f && wuerfel(Math.floor(uhr * 3) + n) < 0.5)
            feuer.push(() => funke(steht.x + Math.cos(front) * 13 * f, steht.y + Math.sin(front) * 13 * f * TIEFE - 13 * f, 4.5 * f));
        } else if (!beritten) {
          // Die vorderste Reihe feuert, die Mündung liegt über dem Boden.
          const vorn = (d: number) => [platz.x + Math.cos(front) * d, platz.y + Math.sin(front) * d * TIEFE - 10 * f] as const;
          if (takt < 0.09) feuer.push(() => blitz(...vorn(12 * f), (symbol ? 11 : 6) * f));
          else if (takt < 0.6) feuer.push(() => rauch(...vorn((13 + 16 * takt) * f), (5 + 13 * takt) * f, 0.8 * (0.6 - takt) * (1 / 0.6)));
        }
      }

      // Das Banner steht hinter der Mitte. Auf der Flucht fällt es.
      const { fahne } = einheit;
      if (fahne && flucht < 0.6) {
        const tief = einzeln ? 0 : (linie * reihen * by * f) / 2 + 2 * f;
        const fuss = { x: ort.x - Math.cos(front) * tief + (einzeln ? 15 * f : 0), y: ort.y - Math.sin(front) * tief * TIEFE };
        figuren.push({
          y: fuss.y,
          blass: 1 - flucht,
          male: () => {
            const [breite, mast] = [19 * f, 39 * f];
            s.beginPath();
            s.moveTo(fuss.x, fuss.y);
            s.lineTo(fuss.x, fuss.y - mast);
            s.lineCap = "round";
            s.lineWidth = 2 * f;
            s.strokeStyle = "#3a2614";
            s.stroke();
            maleFahne(s, fahne, fuss.x, fuss.y - mast, breite);
          },
        });
      }
      const mast = fahne && flucht < 0.6 ? 24 * f : 0;
      koerper.push({ x: ort.x - rx, y: ort.y - ry - KOPF * f - mast, b: 2 * rx, h: 2 * ry + KOPF * f + mast });
      beschriftung.push({
        ziel: ort,
        hoehe: ry,
        zeilen: [einheit.name, staerkeText(einheit, mann)].filter(Boolean),
        farbe,
        unten: einheit.seite === 1,
        blass: flucht > 0.5,
      });
    }

    // Wer weiter unten steht, steht vorne.
    if (bereit) {
      for (const { blass, male } of figuren.sort((a, b) => a.y - b.y)) {
        s.globalAlpha = blass;
        male();
      }
      s.globalAlpha = 1;
      for (const male of feuer) male();
    }

    for (const [i, { x, y, tobt, wann, name }] of orte.entries()) {
      if (tobt) {
        for (let n = 0; n < (pulver ? 16 : 9); n++) {
          const alter = rest(uhr * 0.32 + wuerfel(i * 31 + n));
          const [w, weit] = [wuerfel(i * 17 + n + 0.2) * 7, (8 + 38 * wuerfel(n + 0.4)) * g];
          rauch(x + Math.cos(w) * weit, y + Math.sin(w) * weit * 0.7 - alter * 16 * g, (7 + 22 * alter) * g, (pulver ? 0.75 : 0.4) * (1 - alter), !pulver);
        }
        for (let n = 0; n < 6; n++) {
          const takt = Math.floor(uhr * 5 + n * 1.7);
          if (wuerfel(takt * 3.1 + n) < 0.4) {
            const da = [x + (wuerfel(takt + n) - 0.5) * 70 * g, y + (wuerfel(takt + n + 0.5) - 0.5) * 46 * g] as const;
            if (pulver) blitz(...da, (4 + 6 * wuerfel(takt)) * g);
            else funke(...da, (3 + 4 * wuerfel(takt)) * g);
          }
        }
      }
      if (t < wann - VOR) continue;
      schwerter(x, y, tobt ? 1 + 0.12 * Math.sin(uhr * 14) : 1);
      const art = `italic 700 ${14.5 * g}px ${SCHRIFT}`;
      s.font = art;
      const b = s.measureText(name).width;
      schrift(name, x, y + 22 * g, art, "#7a1d12");
      schilder.push({ x: x - b / 2, y: y - 12 * g, b, h: 42 * g });
    }

    // Schilder suchen sich den nächsten freien Platz: Die eine Seite zuerst oben, die andere zuerst unten.
    const deckt = (a: Feld, b: Feld) =>
      Math.max(0, Math.min(a.x + a.b, b.x + b.b) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const zuletzt: (() => void)[] = [];
    for (const { ziel, hoehe, zeilen, farbe, unten, blass } of beschriftung) {
      s.font = `700 ${13.5 * g}px ${SCHRIFT}`;
      const b = Math.max(...zeilen.map((z) => s.measureText(z).width * (z === zeilen[0] ? 1 : 0.88))) + 17 * g;
      const h = (zeilen.length > 1 ? 36 : 22) * g;
      if (ziel.x < -b || ziel.y < -h || ziel.x > breit + b || ziel.y > hoch + h) continue;
      // Der beste Platz verdeckt nichts und liegt nahe. Wo das Schild schon stand, bleibt es möglichst.
      let platz: Feld = { x: ziel.x - b / 2, y: ziel.y - hoehe - h - (9 + KOPF) * g, b, h };
      let [kosten, wahl] = [Infinity, ""];
      for (let stufe = 0; stufe < 9; stufe++) {
        for (const oben of [true, false]) {
          for (const seite of [0, 0.55, -0.55, 1, -1]) {
            const abstand = hoehe + (9 + stufe * 15 + (oben ? KOPF : 0)) * g;
            const feld = { x: klemme(ziel.x - b / 2 + seite * b, 6, breit - b - 6), y: oben ? ziel.y - abstand - h : ziel.y + abstand, b, h };
            if (feld.y < 0 || feld.y + h > hoch - verdeckt) continue;
            const hier = `${stufe} ${oben} ${seite}`;
            const flaeche_ = [...schilder, ...koerper].reduce((summe, f) => summe + deckt(feld, f), 0);
            const preis = flaeche_ * 2 + (stufe * 30 + Math.abs(seite) * 25 + (oben === unten ? 20 : 0) - (hier === plaetze.get(zeilen[0]) ? 45 : 0)) * g;
            if (preis < kosten) [platz, kosten, wahl] = [feld, preis, hier];
          }
        }
      }
      plaetze.set(zeilen[0], wahl);
      schilder.push(platz);
      const { x, y } = platz;
      zuletzt.push(() => zettel({ x, y, b, h }, zeilen, farbe, blass));
      // Der Strich zur Truppe liegt unter allen Zetteln, sonst streicht er Namen durch.
      s.beginPath();
      s.moveTo(ziel.x, ziel.y);
      s.lineTo(klemme(ziel.x, x + 6, x + b - 6), klemme(ziel.y, y, y + h));
      s.strokeStyle = farbe;
      s.lineWidth = 1.6 * g;
      s.stroke();
    }
    for (const lege of zuletzt) lege();
  }

  function schwerter(x: number, y: number, mal: number) {
    s.save();
    s.translate(x, y);
    s.scale(mal * g, mal * g);
    s.lineCap = "round";
    for (const [farbe, dick] of [["#fffaf0", 6], ["#2d2113", 2.6]] as const) {
      s.strokeStyle = farbe;
      s.lineWidth = dick;
      s.beginPath();
      for (const r of [1, -1]) {
        s.moveTo(-8 * r, -9);
        s.lineTo(6 * r, 7);
        s.moveTo(2 * r, 8);
        s.lineTo(8 * r, 3);
        s.moveTo(6 * r, 7);
        s.lineTo(9 * r, 10);
      }
      s.stroke();
    }
    s.restore();
  }

  karte.on("move", zeichne);
  const waechter = new ResizeObserver(zeichne);
  waechter.observe(flaeche);
  return {
    bereit() {
      bereit = true;
      zeichne();
    },
    zeige(neu: Szene) {
      szene = neu;
      zeichne();
    },
    weg() {
      karte.off("move", zeichne);
      waechter.disconnect();
      flaeche.remove();
    },
  };
}
