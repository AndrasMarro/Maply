import { useState } from "react";
import { kilometer, type Wanderung } from "./wanderungen";

const B = 330;
const H = 110;
const OBEN = 8;

/** Höhe über die Strecke. `onZeiger` meldet den Anteil des Wegs, damit die Karte die Stelle zeigt. */
export function Hoehenprofil({
  w,
  onZeiger,
}: {
  w: Pick<Wanderung, "profil" | "hoch" | "tief" | "meter">;
  onZeiger: (anteil?: number) => void;
}) {
  const [i, setI] = useState<number>();
  const { profil } = w;
  // Unter 200 m Unterschied sähe sonst jeder Hügel wie ein Berg aus.
  const spanne = Math.max(200, w.hoch - w.tief);
  const unten = Math.max(0, (w.hoch + w.tief) / 2 - spanne / 2);
  const x = (n: number) => (n / (profil.length - 1)) * B;
  const y = (hoehe: number) => OBEN + (1 - (hoehe - unten) / spanne) * (H - OBEN);
  const linie = profil.map((h, n) => `${x(n).toFixed(1)},${y(h).toFixed(1)}`).join("L");
  const zeige = (n?: number) => {
    setI(n);
    onZeiger(n === undefined ? undefined : n / (profil.length - 1));
  };
  const text = (n: number) => `${kilometer((n / (profil.length - 1)) * w.meter)}: ${profil[n]} m ü. M.`;

  return (
    <figure className="profil">
      <figcaption>
        <span>{i === undefined ? "Höhenprofil" : text(i)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${B} ${H}`} aria-hidden="true">
        <path className="flaeche" d={`M0,${H}L${linie}L${B},${H}Z`} />
        <path className="linie" d={`M${linie}`} />
        {i !== undefined && (
          <>
            <path className="zeiger" d={`M${x(i)},0V${H}`} />
            <circle cx={x(i)} cy={y(profil[i])} r="5" />
          </>
        )}
      </svg>
      <input
        type="range"
        aria-label="Stelle im Höhenprofil"
        aria-valuetext={text(i ?? 0)}
        min={0}
        max={profil.length - 1}
        value={i ?? 0}
        onChange={(e) => zeige(Number(e.target.value))}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const anteil = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
          zeige(Math.round(anteil * (profil.length - 1)));
        }}
        onPointerLeave={() => zeige()}
        onBlur={() => zeige()}
      />
      <div className="achse">
        <span>Start {profil[0]} m</span>
        <span>
          höchster Punkt {w.hoch} m
        </span>
        <span>Ziel {profil.at(-1)} m</span>
      </div>
    </figure>
  );
}
