/**
 * Fahnen der Schlachten, von Hand vereinfacht gezeichnet auf 24 mal 16. Sie kommen ohne Netz aus und bleiben auch
 * wenige Millimeter gross noch erkennbar. Jede ist eine Liste von Farbe und Form, die erste füllt das Tuch.
 */
const TUCH = "M0 0h24v16H0Z";
const OBEN = "M0 0h24v8H0Z";
const LINKS = "M0 0h12v16H0Z";
const ADLER =
  "M12 1.6l1 1.3-.5 1.3 1 .8 3.4-2.4 1.8.3-.4 4.4-2.3 2.3-2 .2.8 1.7 1.5.9-1.9.4-1-1-1.4 2.6-1.4-2.6-1 1-1.9-.4 1.5-.9.8-1.7-2-.2L5.7 7.3 5.3 2.9l1.8-.3L10.5 5l1-.8-.5-1.3Z";
/** Eine Lilie mit der Mitte bei x, y */
const lilie = (x: number, y: number) =>
  `M${x} ${y - 3}c1.1 1.2 1.2 2.2.5 3.2 1.1-.9 2.3-.4 2.1.9-.7-.4-1.4-.1-1.6.6h-.4l.4 1.4h-2l.4-1.4h-.4c-.2-.7-.9-1-1.6-.6-.2-1.3 1-1.8 2.1-.9-.7-1-.6-2 .5-3.2Z`;
/** Der aufrechte Bär von Appenzell und St. Gallen */
const BAER =
  "M10.4 1.6l1-.6.7.7 1.7.3 1.4 1.7.7 3.2-.1 2.6.9 2.2-.3 3.2h-2.3l.3-.9.6-.3-.9-2-1.5 1.1-.5 2.1h-2.3l.3-.9.7-.3.2-2.5.4-2.1-.3-1.2-2.3 1-.8-.9.3-.7 2.5-1.5-2.4-.3-.3-1.2.7-.4 2.5.1-.1-.8-1.7-.2-.2-.8Z";
const ROT = "#c8202a";

const FAHNEN = {
  BE: [[ROT, TUCH], ["#f4c430", "M0 16v-6L16 0h8v5.5L8.5 16Z"], ["#1b1b1b", "M5.5 12.2l2.3-3.4 4.3-2.5 3.4-3 2.2.3-.5 1.9-1.9.9.3 2.5-1.5.5-.7-1.7-2.7 1.7.5 2.2-1.6.6-.9-2-1.4 1.8.1 1.5-1.5.4Z"]],
  UR: [["#f4c430", TUCH], ["#1b1b1b", "M7 2.6c.2 2.5 1.5 3.7 3.2 4l.7 5.4c.4 1.2 1.8 1.2 2.2 0l.7-5.4c1.7-.3 3-1.5 3.2-4-1.2 1.5-2.3 1.8-3.2 1.8h-3.6c-.9 0-2-.3-3.2-1.8Z"], [ROT, "M10.7 12.2h2.6l-.5 2.2h-1.6Z"]],
  SZ: [["#d5121c", TUCH], ["#fff", "M4 2h1.6v1.7h1.7v1.6H5.6V7H4V5.3H2.3V3.7H4Z"]],
  UW: [["#fff", TUCH], [ROT, OBEN]],
  LU: [["#fff", TUCH], ["#1f5fae", LINKS]],
  ZH: [["#fff", TUCH], ["#1f5fae", "M0 0l24 16H0Z"]],
  ZG: [["#fff", TUCH], ["#1f5fae", "M0 5.3h24v5.4H0Z"]],
  GL: [[ROT, TUCH], ["#1b1b1b", "M11 3a1.5 1.5 0 0 1 3 0c0 .8-.3 1.2-.7 1.6l2 1.2.7 8.2H9l.8-8.2 2-1.2c-.5-.4-.8-.8-.8-1.6Z"], ["#f4c430", "M17 2h1v12h-1Z"]],
  SO: [["#fff", TUCH], [ROT, OBEN]],
  FR: [["#fff", TUCH], ["#1b1b1b", OBEN]],
  BS: [["#fff", TUCH], ["#1b1b1b", "M11 14V6.5c-1.7-.6-1.9-3.7.9-4.2 2.5-.3 3.5 2.3 1.9 3.5-.6-1.5-1.3-1.7-1.9-1.3-.7.6.1 1.5 1.1 1.7V14l-1 1Z"]],
  AI: [["#fff", TUCH], ["#1b1b1b", BAER]],
  stgallen: [["#f4c430", TUCH], ["#1b1b1b", BAER]],
  eidgenossen: [[ROT, TUCH], ["#fff", "M10 2.5h4v3.5h5v4h-5v3.5h-4V10H5V6h5Z"]],
  oesterreich: [["#fff", TUCH], [ROT, "M0 0h24v5.3H0ZM0 10.7h24V16H0Z"]],
  kaiser: [["#f4c430", TUCH], ["#1b1b1b", ADLER]],
  tirol: [["#fff", TUCH], [ROT, ADLER]],
  polen: [[ROT, TUCH], ["#fff", ADLER]],
  burgund: [["#fff", TUCH], [ROT, "M0 0h3.5L12 5.7 20.5 0H24v2.3L15.5 8 24 13.7V16h-3.5L12 10.3 3.5 16H0v-2.3L8.5 8 0 2.3Z"]],
  savoyen: [[ROT, TUCH], ["#fff", "M9.5 0h5v5.5H24v5h-9.5V16h-5v-5.5H0v-5h9.5Z"]],
  nidau: [[ROT, TUCH], ["#f4c430", "M7 0h10v16H7Z"], ["#1b1b1b", "M7 5l5-4 5 4v2.2l-5-4-5 4ZM7 10l5-4 5 4v2.2l-5-4-5 4ZM7 15l5-4 5 4v1h-1.2L12 13.2 8.2 16H7Z"]],
  lilien: [["#1f4fa0", TUCH], ["#f4c430", [[6, 4.5], [18, 4.5], [12, 11.5]].map(([x, y]) => lilie(x, y)).join("")]],
  frankreich: [["#fff", TUCH], ["#1f3f94", "M0 0h8v16H0Z"], [ROT, "M16 0h8v16h-8Z"]],
  russland: [["#fff", TUCH], ["#1f4fa0", "M0 5.3h24v5.4H0Z"], [ROT, "M0 10.7h24V16H0Z"]],
  osmanen: [["#b3121d", TUCH], ["#fff", "M13.5 3.2a5 5 0 1 0 0 9.6 5.8 5.8 0 0 1 0-9.6ZM17 5.5l.8 1.7 1.9.2-1.4 1.3.4 1.9-1.7-1-1.7 1 .4-1.9-1.4-1.3 1.9-.2Z"]],
  bayern: [["#fff", TUCH], ["#3b8fd0", "M4 0h4L4 8 0 0ZM12 0h4l-4 8-4-8ZM20 0h4l-4 8-4-8ZM4 8l4 8H0ZM12 8l4 8H8ZM20 8l4 8h-8Z"]],
  sachsen: [["#f4c430", TUCH], ["#1b1b1b", "M0 0h24v3.2H0ZM0 6.4h24v3.2H0ZM0 12.8h24V16H0Z"], ["#2e8b3d", "M0 0h4l20 13v3h-4L0 3Z"]],
} satisfies Record<string, [string, string][]>;

export type Fahne = keyof typeof FAHNEN;
export const formen = (name: Fahne) => FAHNEN[name] as [string, string][];

const pfade = new Map<string, Path2D>();
/** Zeichnet das Tuch mit der linken oberen Ecke bei x, y. */
export function maleFahne(s: CanvasRenderingContext2D, name: Fahne, x: number, y: number, breit: number) {
  s.save();
  s.translate(x, y);
  s.scale(breit / 24, breit / 24);
  for (const [farbe, form] of formen(name)) {
    if (!pfade.has(form)) pfade.set(form, new Path2D(form));
    s.fillStyle = farbe;
    s.fill(pfade.get(form)!, "evenodd");
  }
  s.lineWidth = 0.9;
  s.strokeStyle = "rgb(45 33 19 / 0.75)";
  s.strokeRect(0, 0, 24, 16);
  s.restore();
}
