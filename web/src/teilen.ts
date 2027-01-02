import type { Punkt } from "./laden";
import type { Tour } from "./touren";

/**
 * Eine Tour als Text für einen Link. Der Teil hinter dem # bleibt im Browser, kein Server bekommt ihn zu sehen.
 * Zeiten und Datum einer Aufnahme gehen nicht mit.
 */
export async function packe({ w, punkte }: Pick<Tour, "w" | "punkte">, linie = w.linie): Promise<string> {
  const { name, von, nach, meter, auf, ab, minuten, tief, hoch, schwer, amtlich, markiert, kantone, profil } = w;
  const inhalt = { name, von, nach, meter, auf, ab, minuten, tief, hoch, schwer, amtlich, markiert, kantone, profil, linie, punkte };
  const strom = new Blob([JSON.stringify(inhalt)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(strom).arrayBuffer());
  return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Mehr macht kein Link von Maply. Die Grenze schützt auch vor Text, der sich riesig auspackt. */
const LAENGSTER = 20_000;
const MEIST_PUNKTE = 20_000;

const zahl = (z: unknown, von: number, bis: number): z is number => typeof z === "number" && z >= von && z <= bis;
const text = (t: unknown): t is string => typeof t === "string" && t.length <= 200;
const inDenAlpen = (lon: unknown, lat: unknown) => zahl(lon, 4, 19) && zahl(lat, 44, 50);

/**
 * Liest die Tour aus einem Link. Ein Link kann von irgendwem kommen: Übernommen wird nur, was hier geprüft ist,
 * und die Tour bekommt eine neue Kennung, damit sie keine eigene überschreibt.
 */
export async function liesTour(gepackt: string, dekodiere: (linie: string) => Punkt[], kennung: string): Promise<Tour | undefined> {
  if (gepackt.length > LAENGSTER) return;
  try {
    const bytes = Uint8Array.from(atob(gepackt.replaceAll("-", "+").replaceAll("_", "/")), (z) => z.charCodeAt(0));
    const t = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).json();
    const { name, von, nach, meter, auf, ab, minuten, tief, hoch, schwer, amtlich, markiert, kantone, profil, linie, punkte } = t;
    const gut =
      [von, nach].every(text) &&
      (name === undefined || text(name)) &&
      zahl(meter, 1, 2e6) &&
      zahl(minuten, 1, 1e5) &&
      [auf, ab].every((z) => zahl(z, 0, 1e5)) &&
      [tief, hoch].every((z) => zahl(z, -100, 5000)) &&
      (schwer === undefined || (zahl(schwer, 1, 6) && Number.isInteger(schwer))) &&
      (markiert === undefined || zahl(markiert, 0, 1)) &&
      Array.isArray(kantone) && kantone.length < 40 && kantone.every(text) &&
      Array.isArray(profil) && profil.length > 1 && profil.length <= 400 && profil.every((z) => zahl(z, -100, 5000)) &&
      typeof linie === "string" &&
      (punkte === undefined ||
        (Array.isArray(punkte) &&
          punkte.length > 1 &&
          punkte.length <= 40 &&
          punkte.every((p) => inDenAlpen(p?.lon, p?.lat) && (p.name === undefined || text(p.name)))));
    if (!gut) return;
    const weg = dekodiere(linie);
    if (weg.length < 2 || weg.length > MEIST_PUNKTE || !weg.every(([lon, lat]) => inDenAlpen(lon, lat))) return;
    return {
      w: { id: kennung, name, route: "Mit dir geteilt", von, nach, meter, auf, ab, minuten, tief, hoch, schwer, amtlich: amtlich === true, markiert, kantone, profil, linie },
      punkte: punkte?.map(({ lon, lat, name }: { lon: number; lat: number; name?: string }) => ({ lon, lat, name })),
      stand: Date.now(),
    };
  } catch (e) {
    console.warn("Geteilte Tour", e);
  }
}
