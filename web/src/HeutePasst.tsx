import { useEffect, useRef, useState } from "react";
import { FAHRPLAN, merkeStartort, ortszeit, startort, uhr, womit } from "./fahrplan";
import { tagName } from "./festungen";
import { useOrtsbild } from "./fotos";
import { gebiete, landVon } from "./kantone";
import { type Ort, SYMBOL } from "./orte";
import { Ortsbild } from "./Ortsbild";
import { naechsterMoeglicher, Nichts, PAUSE, sucheVorschlag, UNGEMUETLICH, type Vorschlag } from "./passt";
import { himmel, rund } from "./vorhersage";
import { dauer, kilometer, titel, type Wanderung } from "./wanderungen";
import { Zeichen } from "./Zeichen";

/** Bleibt bis zum Neuladen, auch wenn man zwischendurch etwas anderes öffnet. */
let letzter: Vorschlag | undefined;
const gezeigt = new Set<string>();

const TAG = 86_400_000;
const gross = (s: string) => s[0].toUpperCase() + s.slice(1);

type Props = {
  bereit: boolean;
  /** Kennungen der Wanderungen, die man schon gemacht hat */
  gemacht: string[];
  onWanderung: (w: Wanderung) => void;
  onOrt: (o: Ort) => void;
};

/** Ein Vorschlag pro Tag, begründet mit Wetter, Licht, Jahreszeit und Fahrplan */
export function HeutePasst({ bereit, gemacht, onWanderung, onOrt }: Props) {
  const [von, setVon] = useState(startort);
  const [tag, setTag] = useState(() => letzter?.tag ?? naechsterMoeglicher());
  const [vorschlag, setVorschlag] = useState(letzter);
  const [zustand, setZustand] = useState<"ruht" | "sucht" | string>("ruht");
  const lauf = useRef<AbortController>(undefined);
  useEffect(() => () => lauf.current?.abort(), []);

  const heute = ortszeit(Date.now()).slice(0, 10);
  const tage = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(heute) + i * TAG).toISOString().slice(0, 10));

  const suche = async () => {
    lauf.current?.abort();
    const abbruch = (lauf.current = new AbortController());
    setZustand("sucht");
    setVorschlag(undefined);
    merkeStartort(von.trim());
    try {
      const neu = await sucheVorschlag(von.trim(), tag, new Set([...gemacht, ...gezeigt]), abbruch.signal);
      gezeigt.add(neu.w.id);
      letzter = neu;
      setVorschlag(neu);
      setZustand("ruht");
    } catch (e) {
      if (abbruch.signal.aborted) return;
      console.error("Heute passt", e);
      setZustand(e instanceof Nichts ? e.message : "Wetter oder Fahrplan antworten gerade nicht. Versuch es später noch einmal.");
    }
  };

  return (
    <section className="passt" aria-labelledby="passt">
      <h2 id="passt">Was passt {tagName(tag, heute).replace(/^(\S+),.*/, "am $1")}?</h2>
      {vorschlag && <Karte v={vorschlag} onWanderung={onWanderung} onOrt={onOrt} />}
      <form
        className="fahrplan kurz"
        onSubmit={(e) => {
          e.preventDefault();
          suche();
        }}
      >
        <label>
          Ab
          <input type="text" required placeholder="Dein Bahnhof" value={von} onChange={(e) => setVon(e.target.value)} />
        </label>
        <label>
          Tag
          <select
            value={tag}
            onChange={(e) => {
              setTag(e.target.value);
              setVorschlag(undefined);
            }}
          >
            {tage.map((t) => (
              <option key={t} value={t}>
                {gross(tagName(t, heute))}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={!bereit || zustand === "sucht"}>
          {vorschlag ? "Etwas anderes" : "Vorschlag suchen"}
        </button>
      </form>
      <p role="status">{zustand === "sucht" ? "Maply vergleicht Wetter, Licht und Fahrplan …" : zustand !== "ruht" && zustand}</p>
    </section>
  );
}

function Karte({ v, onWanderung, onOrt }: { v: Vorschlag; onWanderung: (w: Wanderung) => void; onOrt: (o: Ort) => void }) {
  const { w, ort, wetter, hin, zurueck } = v;
  const bild = useOrtsbild(ort);
  const grad = wetter.map((s) => s.grad).filter(Number.isFinite);
  const regen = wetter.reduce((s, x) => s + (x.regen || 0), 0);
  const boeen = Math.max(...wetter.map((s) => s.boeen || 0));
  const mittags = wetter[Math.floor(wetter.length / 2)];
  const schlecht = v.urteil < UNGEMUETLICH;
  const [tief, hoch] = [rund(Math.min(...grad)), rund(Math.max(...grad))];
  return (
    <>
      <button type="button" className="tageskarte" onClick={() => onWanderung(w)}>
        {ort && (
          <span className="foto">
            <Ortsbild ort={ort} quelle={bild?.quelle} />
          </span>
        )}
        <span>
          <small>{[w.route, gebiete(w.kantone)].filter(Boolean).join(", ")}</small>
          <strong>{titel(w)}</strong>
          <span>
            {dauer(w.minuten)}, {kilometer(w.meter)}, {w.auf} m Aufstieg
          </span>
          {ort && <small>Am Weg: {ort.name}</small>}
        </span>
      </button>
      {schlecht && <p className="warnung">Schönes Wetter gibt es an diesem Tag rund um deinen Bahnhof nicht. Hier ist es noch am besten.</p>}
      <ul className="gruende">
        <li>
          <Zeichen name="sonne" />
          <span>
            {gross(himmel(mittags.code))}, {tief === hoch ? `${hoch}°` : `${tief} bis ${hoch}°`},{" "}
            {regen < 0.2 ? "trocken" : `${regen.toFixed(1).replace(".", ",")} mm Niederschlag`}
            {boeen >= 40 && `, Böen bis ${rund(boeen)} km/h`}
          </span>
        </li>
        <li>
          <Zeichen name="kalender" />
          <span>
            Um {uhr(v.amZiel)} am Ziel, hell bis {uhr(v.sonneBis)}
          </span>
        </li>
        <li>
          <Zeichen name="route" />
          <span>
            Hin {uhr(hin.ab)} – {uhr(hin.an)} bis {w.start!.name}
            <small>{womit(hin)}</small>
            Zurück {uhr(zurueck.ab)} – {uhr(zurueck.an)} ab {w.ziel!.name}
            <small>{womit(zurueck)}</small>
          </span>
        </li>
        <li>
          <Zeichen name="berg" />
          <span>Höchster Punkt {w.hoch} m, dort liegt um diese Zeit meist kein Schnee</span>
        </li>
      </ul>
      {v.drinnen.length > 0 && (
        <>
          <h3>Oder drinnen</h3>
          <ul className="liste">
            {v.drinnen.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onOrt(o)}>
                  <img src={SYMBOL[o.art]} alt="" width="26" height="26" />
                  <span>
                    {o.name}
                    <small>{o.typ}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="leise">
        Gerechnet mit {dauer(PAUSE)} Pause. Wetter: Open-Meteo, Fahrplan: {FAHRPLAN[landVon(w.kantone[0]) ?? "ch"].name}.
      </p>
    </>
  );
}
