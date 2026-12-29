import { type CSSProperties, useEffect, useRef, useState } from "react";
import { pegel, schalteTon, useLautstaerke } from "./klang";
import { ALLE, kantonName, landVon } from "./kantone";
import { LAENDER, type Land } from "./land";
import { Lautstaerke } from "./Lautstaerke";
import { flagge, HYMNEN, klangVon, seiteVon } from "./symbole";
import { Zeichen } from "./Zeichen";

const STREIFEN = 12;
/** Schweizer Fahnen sind quadratisch. */
const SEITEN: Record<Land, string> = { ch: "1", at: "3 / 2", li: "5 / 3" };

/** Eine wehende Fahne aus schmalen Streifen, die nacheinander auf und ab gehen */
export function Fahne({ von }: { von: string }) {
  return (
    <span
      className="fahne"
      style={{ "--bild": `url("${flagge(von)}")`, "--n": STREIFEN, aspectRatio: SEITEN[landVon(von) ?? (von as Land)] } as CSSProperties}
      aria-hidden="true"
    >
      {Array.from({ length: STREIFEN }, (_, i) => (
        <i key={i} style={{ "--i": i } as CSSProperties} />
      ))}
    </span>
  );
}

/** Es spielt immer nur eine Hymne, auch wenn der Auftritt über der Seitenleiste liegt. */
let spieler: HTMLAudioElement | undefined;

/** Fahne des Kantons und des Landes. Wo es eine freie Aufnahme gibt, spielt ein Klick darauf die Hymne. */
export function Fahnen({ kanton }: { kanton: string }) {
  const [spielt, setSpielt] = useState<string>();
  const [fehler, setFehler] = useState(false);
  const meiner = useRef<HTMLAudioElement>(undefined);
  useEffect(() => () => meiner.current?.pause(), []);
  const laut = useLautstaerke();
  useEffect(() => {
    if (meiner.current) meiner.current.volume = pegel();
  }, [laut]);
  const land = landVon(kanton)!;
  const hymne = spielt ? HYMNEN[spielt] : undefined;

  const klick = (wo: string) => {
    const war = spielt === wo;
    spieler?.pause();
    setFehler(false);
    if (war) return;
    const neu = new Audio(klangVon(HYMNEN[wo]!));
    // Wer eine Hymne antippt, will sie hören.
    if (!laut) schalteTon();
    neu.volume = pegel();
    neu.onpause = () => setSpielt((s) => (s === wo ? undefined : s));
    neu.onended = neu.onpause;
    spieler = meiner.current = neu;
    setSpielt(wo);
    neu.play().catch((e: Error) => {
      // «AbortError» heisst nur, dass schon wieder jemand auf Stopp gedrückt hat.
      if (e.name === "AbortError") return;
      setSpielt(undefined);
      setFehler(true);
    });
  };

  return (
    <div className="fahnen">
      {/* In Liechtenstein ist beides dasselbe. */}
      {(Object.keys(ALLE[land]).length > 1 ? [kanton, land] : [land]).map((wo) => {
        const name = wo === land ? LAENDER[land].name : kantonName(kanton);
        const h = HYMNEN[wo];
        if (!h) {
          return (
            <span key={wo}>
              <Fahne von={wo} />
              <small>{name}</small>
            </span>
          );
        }
        return (
          <button key={wo} type="button" aria-pressed={spielt === wo} aria-label={`Hymne: ${name}`} title={h.titel} onClick={() => klick(wo)}>
            <Fahne von={wo} />
            <small>
              <Zeichen name={spielt === wo ? "pause" : "note"} gross={14} />
              {name}
            </small>
          </button>
        );
      })}
      <p role="status">
        {fehler && "Die Aufnahme lässt sich gerade nicht laden."}
        {hymne && (
          <>
            <Lautstaerke />
            {hymne.titel}. {hymne.hinweis} Aufnahme:{" "}
            <a href={seiteVon(hymne)} target="_blank" rel="noopener">
              {hymne.von}, {hymne.lizenz}
            </a>
          </>
        )}
      </p>
    </div>
  );
}
