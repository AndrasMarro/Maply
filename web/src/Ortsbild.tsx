import { useState } from "react";
import { kachelAdresse } from "./ebenen";
import { landVon } from "./kantone";
import type { Ort } from "./orte";
import { aufWelt } from "./ring";

/** Bei Seen und Skigebieten braucht es mehr Umgebung, sonst sieht man nur Wasser oder Schnee. */
const WEIT = ["natur", "ski"];

/** Der Ort von oben, aus vier bis sechs Kacheln des amtlichen Luftbilds. Das gibt es überall. */
export function Luftbild({ ort }: { ort: Ort }) {
  const land = landVon(ort.kanton) ?? "ch";
  const stufe = WEIT.includes(ort.art) ? 14 : 17;
  const [x, y] = aufWelt([ort.lon, ort.lat]).map((v) => v * 2 ** stufe);
  // Gerechnet ab der eigenen Kachel. Mit den grossen Zahlen der Weltkarte werden SVGs ungenau.
  const [spalte, zeile] = [Math.floor(x), Math.floor(y)];
  const [rx, ry] = [x - spalte, y - zeile];
  const kacheln = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j])).filter(([i, j]) => i < rx + 0.75 && i + 1 > rx - 0.75 && j < ry + 0.5 && j + 1 > ry - 0.5);
  return (
    <span className="luftbild">
      <svg viewBox={`${rx - 0.75} ${ry - 0.5} 1.5 1`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {kacheln.map(([i, j]) => (
          // Etwas grösser, damit zwischen den Kacheln keine Linie durchscheint
          <image key={`${i} ${j}`} href={kachelAdresse(land, "luftbild", stufe, spalte + i, zeile + j)} x={i} y={j} width={1.004} height={1.004} />
        ))}
        <circle cx={rx} cy={ry} r={0.05} />
      </svg>
      <small>Luftbild</small>
    </span>
  );
}

/** Das Foto eines Orts. Fehlt es oder lädt es nicht, kommt der Ort von oben. */
export function Ortsbild({ ort, quelle }: { ort: Ort; quelle?: string }) {
  const [kaputt, setKaputt] = useState<string>();
  if (!quelle || quelle === kaputt) return <Luftbild ort={ort} />;
  return <img src={quelle} alt="" onError={() => setKaputt(quelle)} />;
}
