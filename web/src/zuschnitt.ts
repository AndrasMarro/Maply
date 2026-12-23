import { APP } from "./geraet";
import { kachel } from "./kachel";
import { LAENDER } from "./land";
import { aufWelt, lage } from "./ring";

/**
 * Die Karten von Österreich sind jenseits der Grenze weiss und würden die Schweiz überdecken. Dieses Protokoll schneidet
 * sie an der Grenze ab. In der Adresse steht zuerst die Kachel, dann die echte Adresse.
 */
export const ZUSCHNITT = "zuschnitt";
export const zugeschnitten = (adresse: string) => `${ZUSCHNITT}://{z}/{x}/{y}/${adresse}`;

const ring = LAENDER.at.umriss.map(aufWelt);
let leer: Promise<ArrayBuffer> | undefined;

/** Ein durchsichtiges Bild, für Kacheln ganz ausserhalb */
const nichts = () =>
  (leer ??= (async () => {
    const c = new OffscreenCanvas(1, 1);
    c.getContext("2d");
    return (await c.convertToBlob()).arrayBuffer();
  })());

export async function schneideZu({ url }: { url: string }, halt: AbortController): Promise<{ data: ArrayBuffer | ImageBitmap }> {
  const [, z, x, y, adresse] = url.match(/^\w+:\/\/(\d+)\/(\d+)\/(\d+)\/(.+)$/)!;
  const wo = lage(ring, +z, +x, +y);
  if (wo === "aussen") return { data: (await nichts()).slice(0) };
  const holen = async () => {
    if (APP) return (await kachel({ url: adresse }, halt)).data;
    const antwort = await fetch(adresse, { signal: halt.signal });
    // Knapp ausserhalb gibt es keine Kacheln.
    if (antwort.status === 404) return nichts();
    if (!antwort.ok) throw Object.assign(new Error(`Kachel: HTTP ${antwort.status}`), { status: antwort.status });
    return antwort.arrayBuffer();
  };
  const daten = await holen();
  if (wo === "innen") return { data: daten.slice(0) };
  const bild = await createImageBitmap(new Blob([daten]));
  const n = 2 ** +z;
  const flaeche = new OffscreenCanvas(bild.width, bild.height);
  const stift = flaeche.getContext("2d")!;
  stift.beginPath();
  for (const [px, py] of ring) stift.lineTo((px * n - +x) * bild.width, (py * n - +y) * bild.height);
  stift.clip();
  stift.drawImage(bild, 0, 0);
  bild.close();
  return { data: flaeche.transferToImageBitmap() };
}
