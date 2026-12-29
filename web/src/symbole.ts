import type { Land } from "./land";

/** Flaggen und Hymnen liegen bei Wikimedia Commons, alle Flaggen sind gemeinfrei. */
const COMMONS = "https://commons.wikimedia.org/wiki/";

const FLAGGEN: Record<string, string> = {
  ch: "Switzerland",
  at: "Austria",
  AG: "Canton of Aargau",
  AI: "Canton of Appenzell Innerrhoden",
  AR: "Canton of Appenzell Ausserrhoden",
  BE: "Canton of Bern",
  BL: "Canton of Basel-Landschaft",
  BS: "Canton of Basel",
  FR: "Canton of Fribourg",
  GE: "Canton of Geneva",
  GL: "Canton of Glarus",
  GR: "Canton of Graubünden",
  JU: "Canton of Jura",
  LU: "Canton of Lucerne",
  NE: "Canton of Neuchâtel",
  NW: "Canton of Nidwalden",
  OW: "Canton of Obwalden",
  SG: "Canton of Sankt Gallen",
  SH: "Canton of Schaffhausen",
  SO: "Canton of Solothurn",
  SZ: "Canton of Schwyz",
  TG: "Canton of Thurgau",
  TI: "Canton of Ticino",
  UR: "Canton of Uri",
  VD: "Canton of Vaud",
  VS: "Canton of Valais",
  ZG: "Canton of Zug",
  ZH: "Canton of Zürich",
  Bgld: "Burgenland (state)",
  Ktn: "Carinthia (state)",
  NÖ: "Lower Austria (state)",
  OÖ: "Upper Austria (state)",
  Sbg: "Salzburg (state)",
  Stmk: "Styria (state)",
  Tir: "Tirol (state)",
  Vbg: "Vorarlberg (state)",
  Wien: "Vienna (state)",
  li: "Liechtenstein",
  FL: "Liechtenstein",
};
export const flagge = (wo: string) => `${COMMONS}Special:FilePath/${encodeURIComponent(`Flag of ${FLAGGEN[wo]}.svg`)}?width=330`;

export type Hymne = {
  titel: string;
  /** Ordner und Name der Datei bei Wikimedia Commons */
  datei: string;
  von: string;
  lizenz: string;
  hinweis?: string;
};

const FREI = "gemeinfrei";
/** Nur was es als freie Aufnahme gibt. Die anderen Kantone und Bundesländer haben nur den Knopf fürs Land. */
export const HYMNEN: Record<string, Hymne | undefined> = {
  ch: { titel: "Schweizerpsalm", datei: "e/ee/Swiss_Psalm_(official_instrumental).ogg", von: "Orchestre de la Suisse Romande", lizenz: FREI },
  at: { titel: "Land der Berge, Land am Strome", datei: "7/7c/Land_der_Berge_Land_am_Strome_instrumental.ogg", von: "United States Navy Band", lizenz: FREI },
  li: { titel: "Oben am jungen Rhein", datei: "6/61/Oben_am_jungen_Rhein,_by_the_U.S._Navy_Band.ogg", von: "United States Navy Band", lizenz: FREI },
  BE: { titel: "Berner Marsch", datei: "b/b9/Canton_of_Berne.ogg", von: "Karachima", lizenz: FREI },
  TG: { titel: "Thurgauerlied", datei: "8/82/Konstablergesellschaft_Frauenfeld_-_Thurgauerlied.ogg", von: "Konstablergesellschaft Frauenfeld", lizenz: FREI },
  VS: { titel: "Walliser Hymne", datei: "c/c2/Canton_of_Valais.ogg", von: "Karachima", lizenz: "CC BY-SA 4.0" },
  Ktn: { titel: "Kärntner Heimatlied", datei: "c/c9/Kärntner_Heimatlied.ogg", von: "Land Kärnten", lizenz: "CC0" },
  NÖ: { titel: "Niederösterreichische Landeshymne", datei: "c/c6/Niederösterreichische_Landeshymne.ogg", von: "Land Niederösterreich", lizenz: "CC0" },
  Sbg: { titel: "Salzburger Landeshymne", datei: "3/38/Salzburger_Landeshymne.ogg", von: "Land Salzburg", lizenz: "CC0" },
  Stmk: { titel: "Steirische Landeshymne", datei: "f/f7/Steirische_Landeshymne.ogg", von: "Land Steiermark", lizenz: "CC0" },
  Tir: { titel: "Tiroler Landeshymne", datei: "8/82/Tiroler_Landeshymne.ogg", von: "Land Tirol", lizenz: "CC0" },
  Vbg: { titel: "’s Ländle, meine Heimat", datei: "a/a0/’s_Ländle,_meine_Heimat.ogg", von: "Land Vorarlberg", lizenz: "CC0" },
  Wien: {
    titel: "An der schönen blauen Donau",
    datei: "9/91/Strauss,_An_der_schönen_blauen_Donau.ogg",
    von: "European Archive",
    lizenz: "CC0",
    hinweis: "Wien hat keine amtliche Hymne, der Donauwalzer gilt als heimliche.",
  },
} satisfies Partial<Record<string, Hymne>> & Record<Land, Hymne>;

const datei = (h: Hymne) => encodeURIComponent(h.datei.split("/")[2]);
/** Als MP3, weil iPhones kein Ogg abspielen */
export const klangVon = (h: Hymne) =>
  `https://upload.wikimedia.org/wikipedia/commons/transcoded/${h.datei.split("/").slice(0, 2).join("/")}/${datei(h)}/${datei(h)}.mp3`;
export const seiteVon = (h: Hymne) => `${COMMONS}File:${datei(h)}`;
