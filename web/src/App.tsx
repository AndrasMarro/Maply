import { useEffect, useState } from "react";
import tour from "./beispieltour.json";
import init, { tour_stats } from "./core/core";
import { Karte } from "./Karte";

type Werte = { km: string; auf: number; ab: number; zeit: string };

async function berechne(): Promise<Werte> {
  await init();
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

export function App() {
  const [werte, setWerte] = useState<Werte | "fehler">();
  const [zeigeTour, setZeigeTour] = useState(0);

  useEffect(() => {
    berechne().then(setWerte, (e) => {
      console.error("Rechenkern", e);
      setWerte("fehler");
    });
  }, []);

  return (
    <div className="app">
      <Karte linie={tour.linie} zeigeTour={zeigeTour} />
      <h1 className="marke">Maply</h1>
      <section className="tour" aria-labelledby="tour-name">
        <p className="vorspann">Beispieltour</p>
        <h2 id="tour-name">{tour.name}</h2>
        <p>{tour.via}</p>
        {werte === "fehler" ? (
          <p role="alert">Die Wanderzeit lässt sich in diesem Browser nicht berechnen. Die Karte funktioniert trotzdem.</p>
        ) : (
          <>
            <p className="wegweiser" aria-label={werte && `Wanderzeit ${werte.zeit}`}>
              <span>Andermatt</span>
              <strong>{werte?.zeit ?? "…"}</strong>
            </p>
            <dl>
              <div>
                <dt>Strecke</dt>
                <dd>{werte ? `${werte.km} km` : "…"}</dd>
              </div>
              <div>
                <dt>Aufstieg</dt>
                <dd>{werte ? `${werte.auf} m` : "…"}</dd>
              </div>
              <div>
                <dt>Abstieg</dt>
                <dd>{werte ? `${werte.ab} m` : "…"}</dd>
              </div>
            </dl>
          </>
        )}
        <button type="button" onClick={() => setZeigeTour((n) => n + 1)}>
          Tour auf der Karte zeigen
        </button>
        <p className="hinweis">Gehzeit ohne Pausen. Prüfe vor dem Start Wetter, Saison und Sperrungen.</p>
      </section>
    </div>
  );
}
