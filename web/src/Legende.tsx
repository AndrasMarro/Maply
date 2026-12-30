import type { ReactNode } from "react";
import { figurVon } from "./figuren";
import { Figurbild } from "./Figurbild";
import { zahlText } from "./schlachtfeld";
import { blockgroesse, type Einheit, SEITENFARBEN, type Verlauf } from "./verlauf";

/** Wie stark die beiden Seiten waren, als Balken nebeneinander */
export function Kraefte({ v }: { v: Verlauf }) {
  const { mann } = v.heere;
  return (
    <div className="heere">
      <div aria-hidden="true">
        {mann.map((m, i) => (
          <i key={v.seiten[i]} style={{ flexGrow: m, background: SEITENFARBEN[i] }} />
        ))}
      </div>
      {mann.map((m, i) => (
        <p key={v.seiten[i]}>
          <strong>≈ {zahlText(m)}</strong> <span>{v.seiten[i]}</span>
        </p>
      ))}
    </div>
  );
}

const ANLAGEN: Record<string, string> = { mauer: "Stadtmauer mit Bastionen", graben: "Laufgräben", hag: "Palisade", bruecke: "Brücke", letzi: "Letzi, eine Sperrmauer" };

export function Legende({ v, alt }: { v: Verlauf; alt: boolean }) {
  const einheiten = Object.values(v.einheiten);
  const block = blockgroesse(v);
  const [a] = SEITENFARBEN;
  const zeichen: [ReactNode, string][] = [];
  const stelle = (e: Einheit | undefined, text: string, bemalt = true) =>
    e && zeichen.push([<Figurbild name={figurVon(e, v)} seite={e.seite} bemalt={bemalt} />, text]);
  const zuFuss = einheiten.filter((e) => !e.zeichen && !e.reiter);
  stelle(
    zuFuss.find((e) => e.mann) ?? zuFuss[0],
    `1 Figur ≈ ${zahlText(block)} Mann${einheiten.some((e) => e.zahl?.includes("Bataillone")) ? " oder 1 Bataillon" : ""}`,
  );
  stelle(einheiten.find((e) => e.reiter), "Reiter");
  stelle(einheiten.find((e) => e.zeichen === "geschuetz"), "Geschütze");
  stelle(einheiten.find((e) => !e.mann && !e.zahl && e.zeichen !== "stab"), "Unbemalt: Stärke unbekannt", false);
  const zeilen: [ReactNode, string][] = [];
  zeilen.push(
    [<path d="M2 9h24V4l12 8-12 8v-5H2Z" fill={a} fillOpacity="0.45" stroke={a} />, "Marsch oder Angriff"],
    [<path d="M2 9h24V4l12 8-12 8v-5H2Z" fill={a} fillOpacity="0.2" stroke={a} strokeDasharray="4 3" />, "Weg geschätzt"],
    [<path d="m13 4 14 15M27 4 13 19m-1-5 5 5m11-5-5 5" stroke="#2d2113" strokeWidth="2.4" strokeLinecap="round" />, "Gefecht"],
  );
  for (const art of new Set((v.anlagen ?? []).map((a) => a.art).filter((art) => art !== "ort"))) {
    const bild: Record<string, ReactNode> = {
      mauer: <path d="M4 15h7l3-8h12l3 8h7" stroke="#7a2f1d" strokeWidth="2.6" />,
      graben: <path d="m3 15 6-7 6 7 6-7 6 7 6-7 5 6" stroke="#54301c" strokeWidth="2.2" />,
      hag: <path d="M3 12h34M7 7v10m6-10v10m6-10v10m6-10v10m6-10v10" stroke="#54301c" strokeWidth="2" />,
      bruecke: <path d="M3 12h34M7 7v10m5-10v10m5-10v10m5-10v10m5-10v10m5-10v10" stroke="#54301c" strokeWidth="1.6" />,
      letzi: <path d="M3 12h34" stroke="#7a2f1d" strokeWidth="7" strokeDasharray="7 1.5" />,
    };
    zeilen.push([bild[art], ANLAGEN[art]]);
  }
  return (
    <div className="legende">
      <ul>
        {zeichen.map(([bild, text]) => (
          <li key={text}>
            {bild}
            {text}
          </li>
        ))}
        {zeilen.map(([bild, text]) => (
          <li key={text}>
            <svg viewBox="0 0 40 24" fill="none" aria-hidden="true">
              {bild}
            </svg>
            {text}
          </li>
        ))}
      </ul>
      <p>
        {v.heere.text} Die Zahlen sind gerundet, die Aufstellung und die Banner sind vereinfacht.
        {alt && " Gewässer, Wald und Ortsnamen zeigen den heutigen Stand."} Quellen:{" "}
        {v.heere.quellen.map((q, i) => (
          <span key={q}>
            {i > 0 && "; "}
            <a href={v.quellen[q].url} target="_blank" rel="noopener">
              {v.quellen[q].name}
            </a>
          </span>
        ))}
        .
      </p>
    </div>
  );
}
