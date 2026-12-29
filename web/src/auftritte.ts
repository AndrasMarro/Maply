/**
 * Wie sich ein Kanton oder ein Bundesland vorstellt. Die Farben lehnen sich ans Wappen an: zuerst eine dunkle für den
 * Grund mit weisser Schrift, dann eine helle für den Balken mit dunkler. Höchste Punkte und Hauptorte nach Wikidata.
 * `mitte` liegt möglichst weit weg von der Grenze, dort steht der Name auf der Karte.
 */
type Auftritt = { farben: [grund: string, balken: string]; spruch: string; hauptort: string; gipfel: string; hoehe: number; mitte: [lon: number, lat: number] };

const ROT = "#c1121f";
const GRUEN = "#006b35";
const BLAU = "#14539a";
const SCHWARZ = "#17171a";
const WEISS = "#fffdf7";
const GELB = "#ffd200";

export const AUFTRITTE: Record<string, Auftritt> = {
  AG: { farben: ["#10233f", "#7cc4ff"], spruch: "Schlösser an vier Flüssen", hauptort: "Aarau", gipfel: "Geissfluegrat", hoehe: 908, mitte: [8.18, 47.45] },
  AI: { farben: [SCHWARZ, WEISS], spruch: "Kleiner Kanton, grosser Säntis", hauptort: "Appenzell", gipfel: "Säntis", hoehe: 2501, mitte: [9.4, 47.3] },
  AR: { farben: ["#3a3a40", WEISS], spruch: "Hügel, Hackbrett und Säntisblick", hauptort: "Herisau", gipfel: "Säntis", hoehe: 2501, mitte: [9.28, 47.36] },
  BE: { farben: [ROT, GELB], spruch: "Der Bär mit den Viertausendern", hauptort: "Bern", gipfel: "Finsteraarhorn", hoehe: 4274, mitte: [7.74, 46.66] },
  BL: { farben: [ROT, WEISS], spruch: "Kirschblüten und Burgruinen", hauptort: "Liestal", gipfel: "Hinteri Egg", hoehe: 1169, mitte: [7.8, 47.44] },
  BS: { farben: [SCHWARZ, WEISS], spruch: "Klein, aber oho am Rheinknie", hauptort: "Basel", gipfel: "St. Chrischona", hoehe: 522, mitte: [7.59, 47.56] },
  FR: { farben: [SCHWARZ, WEISS], spruch: "Zwei Sprachen, ein Fondue", hauptort: "Freiburg", gipfel: "Vanil Noir", hoehe: 2389, mitte: [7.09, 46.65] },
  GE: { farben: [ROT, GELB], spruch: "140 Meter Wasserstrahl voraus", hauptort: "Genf", gipfel: "Les Arales", hoehe: 516, mitte: [6.1, 46.19] },
  GL: { farben: [ROT, WEISS], spruch: "Steile Wände, scharfer Ziger", hauptort: "Glarus", gipfel: "Tödi", hoehe: 3612, mitte: [9.1, 46.94] },
  GR: { farben: ["#1b3a5c", GELB], spruch: "150 Täler, drei Sprachen", hauptort: "Chur", gipfel: "Piz Bernina", hoehe: 4048, mitte: [9.71, 46.71] },
  JU: { farben: [ROT, WEISS], spruch: "Der Jüngste in der Runde", hauptort: "Delsberg", gipfel: "Mont Raimeux", hoehe: 1302, mitte: [7.25, 47.35] },
  LU: { farben: [BLAU, WEISS], spruch: "Löwe, Brücke und Drachenberg", hauptort: "Luzern", gipfel: "Brienzer Rothorn", hoehe: 2349, mitte: [8.12, 47.11] },
  NE: { farben: [GRUEN, WEISS], spruch: "Uhren, Absinth und Creux du Van", hauptort: "Neuenburg", gipfel: "Chasseral Ouest", hoehe: 1552, mitte: [6.84, 47.01] },
  NW: { farben: [ROT, WEISS], spruch: "Die Heimat von Winkelried", hauptort: "Stans", gipfel: "Rotstöckli", hoehe: 2900, mitte: [8.41, 46.95] },
  OW: { farben: [ROT, WEISS], spruch: "Bruder Klaus trifft Titlis", hauptort: "Sarnen", gipfel: "Titlis", hoehe: 3238, mitte: [8.19, 46.84] },
  SG: { farben: [GRUEN, WEISS], spruch: "Stiftsbibliothek trifft Churfirsten", hauptort: "St. Gallen", gipfel: "Ringelspitz", hoehe: 3247, mitte: [9.34, 47.13] },
  SH: { farben: [SCHWARZ, GELB], spruch: "Hier springt der Rhein in die Tiefe", hauptort: "Schaffhausen", gipfel: "Hagen", hoehe: 912, mitte: [8.56, 47.73] },
  SO: { farben: [ROT, WEISS], spruch: "Im Bann der Zahl Elf", hauptort: "Solothurn", gipfel: "Hasenmatt", hoehe: 1445, mitte: [7.51, 47.22] },
  SZ: { farben: [ROT, WEISS], spruch: "Gab der Schweiz den Namen", hauptort: "Schwyz", gipfel: "Bös Fulen", hoehe: 2801, mitte: [8.74, 47.04] },
  TG: { farben: [GRUEN, GELB], spruch: "Mostindien am Bodensee", hauptort: "Frauenfeld", gipfel: "Grat", hoehe: 996, mitte: [9.05, 47.58] },
  TI: { farben: ["#a80f1c", "#a9d3ff"], spruch: "Palmen, Burgen und Polenta", hauptort: "Bellinzona", gipfel: "Rheinwaldhorn", hoehe: 3402, mitte: [8.77, 46.41] },
  UR: { farben: [SCHWARZ, GELB], spruch: "Der Stier am Gotthard", hauptort: "Altdorf", gipfel: "Dammastock", hoehe: 3630, mitte: [8.68, 46.83] },
  VD: { farben: [GRUEN, WEISS], spruch: "Chillon, Lavaux und Gletschereis", hauptort: "Lausanne", gipfel: "Les Diablerets", hoehe: 3216, mitte: [6.48, 46.59] },
  VS: { farben: [ROT, WEISS], spruch: "Das Reich der Viertausender", hauptort: "Sitten", gipfel: "Dufourspitze", hoehe: 4634, mitte: [7.67, 46.18] },
  ZG: { farben: [BLAU, WEISS], spruch: "Kirschtorte mit Sonnenuntergang", hauptort: "Zug", gipfel: "Wildspitz", hoehe: 1579, mitte: [8.53, 47.16] },
  ZH: { farben: [BLAU, WEISS], spruch: "Grossstadt mit Hausberg", hauptort: "Zürich", gipfel: "Schnebelhorn", hoehe: 1291, mitte: [8.67, 47.39] },
  Bgld: { farben: [ROT, GELB], spruch: "Störche, Wein und Steppensee", hauptort: "Eisenstadt", gipfel: "Geschriebenstein", hoehe: 884, mitte: [16.81, 47.83] },
  Ktn: { farben: [ROT, GELB], spruch: "Warme Seen, Hohe Tauern", hauptort: "Klagenfurt", gipfel: "Grossglockner", hoehe: 3798, mitte: [14.34, 46.71] },
  NÖ: { farben: [BLAU, GELB], spruch: "Wachau, Wein und Wehrburgen", hauptort: "St. Pölten", gipfel: "Schneeberg", hoehe: 2076, mitte: [15.63, 48.5] },
  OÖ: { farben: [ROT, WEISS], spruch: "Salz, Seen und Dachstein", hauptort: "Linz", gipfel: "Hoher Dachstein", hoehe: 2995, mitte: [13.87, 48.18] },
  Sbg: { farben: [ROT, WEISS], spruch: "Mozart, Festung und Gletscher", hauptort: "Salzburg", gipfel: "Grossvenediger", hoehe: 3657, mitte: [13.08, 47.27] },
  Stmk: { farben: [GRUEN, WEISS], spruch: "Grünes Herz mit Erzberg", hauptort: "Graz", gipfel: "Hoher Dachstein", hoehe: 2995, mitte: [15.19, 47.37] },
  Tir: { farben: [ROT, WEISS], spruch: "Gipfelstürmer mit Goldenem Dachl", hauptort: "Innsbruck", gipfel: "Grossglockner", hoehe: 3798, mitte: [10.81, 47.14] },
  Vbg: { farben: [ROT, WEISS], spruch: "Vom Bodensee ins ewige Eis", hauptort: "Bregenz", gipfel: "Piz Buin", hoehe: 3312, mitte: [9.87, 47.26] },
  Wien: { farben: [ROT, WEISS], spruch: "Kaiser, Kaffeehaus und Riesenrad", hauptort: "Wien", gipfel: "Hermannskogel", hoehe: 544, mitte: [16.39, 48.21] },
  FL: { farben: ["#002b7f", GELB], spruch: "160 Quadratkilometer und ein Fürst", hauptort: "Vaduz", gipfel: "Vordere Grauspitz", hoehe: 2599, mitte: [9.555, 47.14] },
};
