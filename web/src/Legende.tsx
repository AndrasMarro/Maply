import type { ReactNode } from "react";
import { zahlText } from "./schlachtfeld";
import { blockgroesse, SEITENFARBEN, truppenPfad, type Verlauf } from "./verlauf";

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

const ANLAGEN: Record<string, string> = { mauer: "Stadtmauer mit Bastionen", graben: "Laufgräben", hag: "Palisade", bruecke: "Brücke" };

export function Legende({ v, alt }: { v: Verlauf; alt: boolean }) {
  const einheiten = Object.values(v.einheiten);
  const block = blockgroesse(v);
  const [a, b] = SEITENFARBEN;
  const kasten = (extra?: ReactNode, fuellung = a) => (
    <>
      <rect x="8" y="6" width="24" height="12" fill={fuellung} stroke="#2d2113" />
      {extra}
    </>
  );
  const symbol = (zeichen: string) => (
    <path d={truppenPfad({ name: "", seite: 0, zeichen })} fill={b} fillRule="evenodd" transform="translate(8 0)" />
  );
  const zeilen: [ReactNode, string][] = [
    [kasten(), `1 Block ≈ ${zahlText(block)} Mann${einheiten.some((e) => e.zahl?.includes("Bataillone")) ? " oder 1 Bataillon" : ""}`],
  ];
  if (einheiten.some((e) => e.reiter)) zeilen.push([kasten(<path d="M8 18 32 6V18Z" fill="#fffaf0" stroke="#2d2113" />), "Reiter"]);
  if (einheiten.some((e) => !e.mann && !e.zahl && e.zeichen !== "stab")) {
    zeilen.push([kasten(<path d="m9 18 11-12m-4 12L27 6m-4 12 9-10" stroke={a} strokeWidth="2" />, "#fdf8ea"), "Stärke unbekannt"]);
  }
  if (einheiten.some((e) => e.zeichen === "geschuetz")) zeilen.push([symbol("geschuetz"), "Geschütze"]);
  zeilen.push(
    [<path d="M2 9h24V4l12 8-12 8v-5H2Z" fill={a} fillOpacity="0.45" stroke={a} />, "Marsch oder Angriff"],
    [<path d="M2 9h24V4l12 8-12 8v-5H2Z" fill={a} fillOpacity="0.2" stroke={a} strokeDasharray="4 3" />, "Weg geschätzt"],
    [<path d="m13 4 14 15M27 4 13 19m-1-5 5 5m11-5-5 5" stroke="#2d2113" strokeWidth="2.4" strokeLinecap="round" />, "Gefecht"],
  );
  for (const art of new Set((v.anlagen ?? []).map((a) => a.art))) {
    const bild: Record<string, ReactNode> = {
      mauer: <path d="M4 15h7l3-8h12l3 8h7" stroke="#7a2f1d" strokeWidth="2.6" />,
      graben: <path d="m3 15 6-7 6 7 6-7 6 7 6-7 5 6" stroke="#54301c" strokeWidth="2.2" />,
      hag: <path d="M3 12h34M7 7v10m6-10v10m6-10v10m6-10v10m6-10v10" stroke="#54301c" strokeWidth="2" />,
      bruecke: <path d="M3 12h34M7 7v10m5-10v10m5-10v10m5-10v10m5-10v10m5-10v10" stroke="#54301c" strokeWidth="1.6" />,
    };
    zeilen.push([bild[art], ANLAGEN[art]]);
  }
  return (
    <div className="legende">
      <ul>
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
        {v.heere.text} Die Zahlen sind gerundet, die Aufstellung ist vereinfacht.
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
