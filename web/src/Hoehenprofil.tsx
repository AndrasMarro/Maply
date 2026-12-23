import { useState } from "react";
import type { Aufnahme } from "./touren";
import { kilometer, uhrzeit, type Wanderung } from "./wanderungen";

const B = 330;
const H = 110;
const OBEN = 8;
/** Höhe der Tempografik */
const T = 56;
/** Steigung und Tempo gelten für ein Stück von rund 100 m, kürzere schwanken zu stark. */
const STUECK = 50;

const komma = (z: number) => z.toFixed(1).replace(".", ",");

/**
 * Höhe über die Strecke, bei Aufnahmen darunter das Tempo. `onZeiger` meldet den Anteil des Wegs, damit die
 * Karte die Stelle zeigt.
 */
export function Hoehenprofil({
  w,
  aufnahme,
  onZeiger,
}: {
  w: Pick<Wanderung, "profil" | "hoch" | "tief" | "meter">;
  aufnahme?: Aufnahme;
  onZeiger: (anteil?: number) => void;
}) {
  const [i, setI] = useState<number>();
  const { profil } = w;
  const letzte = profil.length - 1;
  // Unter 200 m Unterschied sähe sonst jeder Hügel wie ein Berg aus.
  const spanne = Math.max(200, w.hoch - w.tief);
  const unten = Math.max(0, (w.hoch + w.tief) / 2 - spanne / 2);
  const x = (n: number) => (n / letzte) * B;
  const y = (hoehe: number) => OBEN + (1 - (hoehe - unten) / spanne) * (H - OBEN);

  const schritt = w.meter / letzte;
  const weite = Math.max(1, Math.round(STUECK / schritt));
  /** Wie viel sich ein Wert um die Stelle herum ändert, pro Meter Weg */
  const aenderung = (werte: number[], n: number) => {
    const [a, b] = [Math.max(0, n - weite), Math.min(letzte, n + weite)];
    return (werte[b] - werte[a]) / ((b - a) * schritt);
  };
  const steigung = (n: number) => Math.round(aenderung(profil, n) * 100);
  const steilste = profil.reduce((s, _, n) => Math.max(s, Math.abs(steigung(n))), 0);
  const tempo = aufnahme && profil.map((_, n) => 3.6 / Math.max(aenderung(aufnahme.zeit, n), 0.18));
  const schnellste = Math.max(6, ...(tempo ?? []));

  const pfad = (hoehen: number[]) => hoehen.map((h, n) => `${x(n).toFixed(1)},${h.toFixed(1)}`).join("L");
  const linie = pfad(profil.map(y));
  const zeige = (n?: number) => {
    setI(n);
    onZeiger(n === undefined ? undefined : n / letzte);
  };
  const text = (n: number) =>
    [
      `${kilometer(n * schritt)}: ${profil[n]} m ü. M.`,
      `${steigung(n)} %`,
      aufnahme && `${uhrzeit(aufnahme.beginn + aufnahme.zeit[n] * 1000)} Uhr`,
      tempo && `${komma(tempo[n])} km/h`,
    ]
      .filter(Boolean)
      .join(", ");
  const zeiger = i !== undefined && <path className="zeiger" d={`M${x(i)},0V${H}`} />;

  return (
    <figure className="profil">
      <figcaption>
        <span>{i === undefined ? "Höhenprofil" : text(i)}</span>
      </figcaption>
      <div>
        <svg viewBox={`0 0 ${B} ${H}`} aria-hidden="true">
          <path className="flaeche" d={`M0,${H}L${linie}L${B},${H}Z`} />
          <path className="linie" d={`M${linie}`} />
          {zeiger}
          {i !== undefined && <circle cx={x(i)} cy={y(profil[i])} r="5" />}
        </svg>
        <div className="achse">
          <span>Start {profil[0]} m</span>
          <span>höchster Punkt {w.hoch} m</span>
          <span>Ziel {profil.at(-1)} m</span>
        </div>
        {tempo && (
          <>
            <p className="achse">
              <span>Tempo</span>
              <span>oben {Math.round(schnellste)} km/h</span>
            </p>
            <svg viewBox={`0 0 ${B} ${T}`} aria-hidden="true">
              <path className="linie" d={`M${pfad(tempo.map((v) => 2 + (1 - v / schnellste) * (T - 3)))}`} />
              {zeiger}
              {i !== undefined && <circle cx={x(i)} cy={2 + (1 - tempo[i] / schnellste) * (T - 3)} r="4" />}
            </svg>
          </>
        )}
        <input
          type="range"
          aria-label="Stelle im Höhenprofil"
          aria-valuetext={text(i ?? 0)}
          min={0}
          max={letzte}
          value={i ?? 0}
          onChange={(e) => zeige(Number(e.target.value))}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const anteil = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
            zeige(Math.round(anteil * letzte));
          }}
          onPointerLeave={() => zeige()}
          onBlur={() => zeige()}
        />
      </div>
      <p className="leise">Steilste Stelle: {steilste} %</p>
    </figure>
  );
}
