/** Einfache Strichzeichen in der Farbe des Texts */
const PFADE = {
  zurueck: "M20 12H4m7-7-7 7 7 7",
  zu: "m5 5 14 14M19 5 5 19",
  auf: "m6 9 6 6 6-6",
  weiter: "m9 5 7 7-7 7",
  entdecken: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5Z",
  wandern: "M12 3v18M5 5h12l3 3-3 3H5ZM19 14H8l-3 2.5L8 19h11Z",
  planen: "M6 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM15.5 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H8.5",
  gespeichert: "M6 3.5h12v17l-6-4.5-6 4.5Z",
  laenge: "M3 12h18M3 7v10M21 7v10",
  abstieg: "m5 5 14 14m0-10v10H9",
  kraft: "M13 2.5 5 13.500h6l-1 8 8-11h-6Z",
  kalender: "M4 6h16v14H4Zm0 4.500h16M8 3.500V8m8-4.500V8",
  schild: "M12 21v-7M4 4h12l4 5-4 5H4Z",
  korb: "M4.500 7h15M9.500 7V4h5v3M6.500 7l1 13h9l1-13",
  sonne: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5v2.5m0 15V22M2 12h2.5m15 0H22M4.9 4.9l1.8 1.8m10.6 10.6 1.8 1.8m0-14.2-1.8 1.8M6.7 17.3l-1.8 1.8",
  mond: "M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z",
  ebenen: "m12 3 9 5-9 5-9-5Zm-9 9.5 9 5 9-5M3 17l9 5 9-5",
  spiel: "M7 8h10a5 5 0 0 1 4.8 6.3l-.6 2.2a2.6 2.6 0 0 1-4.6.8L15 15H9l-1.6 2.3a2.6 2.6 0 0 1-4.6-.8l-.6-2.2A5 5 0 0 1 7 8Zm1 2v3m-1.5-1.5h3m6 0h.01",
  karte: "M12 21.5s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12Zm0-9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  route: "M5 19 19 5M9 5h10v10",
  bilder: "M4 5h16v14H4Zm0 11 5-5 4 4 2.5-2.5L20 16M15.5 9h.01",
  gross: "M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5",
  teilen: "M7 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm0 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9.2 10.8l5.6-3.9M9.2 13.2l5.6 3.9",
  datei: "M12 3v12m-5-5 5 5 5-5M4 20h16",
  aufnahme: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  hilfe: "M7 4.5v15l12-7.5Z",
  pause: "M8 5v14m8-14v14",
  note: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  berg: "m2.5 19 7-12.5 4 7L16 10l5.5 9Zm5-9 2 2 2-1.5",
  davor: "M18 5v14L8 12ZM6 5v14",
  danach: "M6 5v14l10-7Zm12 0v14",
  ton: "M4 9.5v5h3.5L12 19V5L7.5 9.5Zm12-1a5 5 0 0 1 0 7m2.5-9.5a8.5 8.5 0 0 1 0 12",
  stumm: "M4 9.5v5h3.5L12 19V5L7.5 9.5Zm12 0 5 5m0-5-5 5",
  neu: "M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18m0-12-2.5 2.5m-7 7L6 18",
} as const;

export type Zeichenname = keyof typeof PFADE;

export const Zeichen = ({ name, gross = 22 }: { name: Zeichenname; gross?: number }) => (
  <svg className="zeichen" viewBox="0 0 24 24" width={gross} height={gross} aria-hidden="true">
    <path d={PFADE[name]} />
  </svg>
);
