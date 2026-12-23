import { useEffect, useState } from "react";
import tour from "./beispieltour.json";
import { tour_stats } from "./core/core";
import { kern } from "./kern";

type Werte = { km: string; auf: number; ab: number; zeit: string };

function berechne(): Werte {
  const s = tour_stats(Float64Array.from(tour.distanz), Float64Array.from(tour.hoehe));
  const werte = {
    km: (s.distance_m / 1000).toFixed(1).replace(".", ","),
    auf: Math.round(s.ascent_m),
    ab: Math.round(s.descent_m),
    zeit: `${Math.floor(s.minutes / 60)} h ${s.minutes % 60} min`,
  };
  s.free();
  return werte;
}

export function Beispieltour({ onZeige }: { onZeige: () => void }) {
  const [werte, setWerte] = useState<Werte | "fehler">();
  useEffect(() => {
    kern.then(berechne).then(setWerte, () => setWerte("fehler"));
  }, []);

  return (
    <section aria-labelledby="tour-name">
      <h2 id="tour-name">Beispieltour</h2>
      <p>
        {tour.name} {tour.via}
      </p>
      {werte === "fehler" ? (
        <p role="alert">Die Wanderzeit lässt sich in diesem Browser nicht berechnen. Die Karte funktioniert trotzdem.</p>
      ) : (
        <>
          <p className="wegweiser" aria-label={werte && `Wanderzeit ${werte.zeit}`}>
            <span>Andermatt</span>
            <strong>{werte?.zeit ?? "…"}</strong>
          </p>
          <p className="leise">
            {werte ? `${werte.km} km, ${werte.auf} m Aufstieg, ${werte.ab} m Abstieg, ohne Pausen` : "…"}
          </p>
        </>
      )}
      <button type="button" className="knopf" onClick={onZeige}>
        Tour auf der Karte zeigen
      </button>
    </section>
  );
}
