import { GANZE_KARTE } from "./land";

const [west, sued, ost, nord] = GANZE_KARTE;
export const GELAENDE = {
  type: "raster-dem" as const,
  tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"],
  encoding: "terrarium" as const,
  tileSize: 512,
  // 13 m pro Pixel. Feiner sieht man auf dem Handy nicht, lädt aber viermal so viel.
  maxzoom: 12,
  bounds: [west - 0.76, sued - 0.4, ost + 0.93, nord + 0.38] as [number, number, number, number],
  attribution: 'Gelände: © <a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">Mapterhorn</a>',
};

/** Für alle Länder dieselben, damit an der Grenze nichts aufhört */
export const BODENKACHELN = { type: "vector" as const, url: "https://tiles.openfreemap.org/planet" };
