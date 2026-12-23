import { type CSSProperties, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Kraefte, Legende } from "./Legende";
import { satzBei } from "./saetze";
import { useEbene } from "./stapel";
import { type Eintrag, SEITENFARBEN, type Verlauf } from "./verlauf";
import { Zeichen } from "./Zeichen";

/** Was der Film rundherum verdeckt, dazu etwas Platz für die Schilder */
export function filmrand() {
  const misst = (was: string) => document.querySelector(`.kino ${was}`)?.getBoundingClientRect() ?? new DOMRect();
  const [titel, seite, pult] = [misst("header"), misst("aside"), misst("footer")];
  // Am Handy liegt die Tafel quer unter dem Titel, sonst rechts.
  const quer = seite.width > window.innerWidth / 2;
  return {
    top: (quer ? seite : titel).bottom + 45,
    bottom: pult.height + (window.innerHeight < 480 ? 25 : 70),
    left: 60,
    right: quer ? 50 : seite.width + 60,
  };
}

type Props = {
  eintrag: Eintrag;
  v: Verlauf;
  stand: number;
  laeuft: boolean;
  alt: boolean;
  ton: boolean;
  onSpiele: () => void;
  onSpringe: (stand: number) => void;
  onTon: () => void;
  onZu: () => void;
};

/** Der Verlauf als Film: Die Karte füllt den Bildschirm, alles andere tritt zurück. */
export function Kino({ eintrag, v, stand, laeuft, alt, ton, onSpiele, onSpringe, onTon, onZu }: Props) {
  const [legende, setLegende] = useState(() => window.innerWidth >= 1000);
  const los = useRef<HTMLButtonElement>(null);
  const zahl = v.schritte.length;
  const nummer = Math.min(Math.floor(stand), zahl - 1);
  const schritt = v.schritte[nummer];
  const amEnde = stand >= zahl;
  const satz = satzBei(schritt.text, stand - nummer);
  useEbene(true, onZu);

  const tasten = useRef<(e: KeyboardEvent) => void>(undefined);
  tasten.current = (e) => {
    if (e.key === "Escape") onZu();
    else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) onSpiele();
    else if (e.key === "ArrowRight" && !(e.target instanceof HTMLInputElement)) onSpringe(Math.min(zahl, nummer + 1));
    else if (e.key === "ArrowLeft" && !(e.target instanceof HTMLInputElement)) onSpringe(Math.max(0, nummer - (stand - nummer < 0.15 ? 1 : 0)));
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const wurzel = document.documentElement;
    wurzel.classList.add("kino-an");
    // Wo es kein Vollbild gibt, etwa am iPhone, füllt der Film das Fenster.
    wurzel.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    const drueckt = (e: KeyboardEvent) => tasten.current?.(e);
    window.addEventListener("keydown", drueckt);
    los.current?.focus({ preventScroll: true });
    // Auf schmalen Karten klappen die Quellen auf den Knopf zusammen, wie sonst beim ersten Verschieben.
    document.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact")?.classList.remove("maplibregl-compact-show");
    return () => {
      wurzel.classList.remove("kino-an");
      window.removeEventListener("keydown", drueckt);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  useEffect(() => {
    // Mit Esc verlässt der Browser das Vollbild selbst, dann ist auch der Film zu Ende.
    const wechsel = () => !document.fullscreenElement && onZu();
    document.addEventListener("fullscreenchange", wechsel);
    return () => document.removeEventListener("fullscreenchange", wechsel);
  }, [onZu]);

  return createPortal(
    <section className="kino" aria-label={`${eintrag.titel} als Film`}>
      <header key={nummer}>
        <p>{schritt.zeit}</p>
        <h2>{schritt.titel}</h2>
      </header>
      <aside>
        <Kraefte v={v} />
        <button type="button" aria-expanded={legende} onClick={() => setLegende(!legende)}>
          Legende
          <Zeichen name="auf" gross={16} />
        </button>
        {legende && <Legende v={v} alt={alt} />}
      </aside>
      {amEnde && (
        <div className="abspann">
          <p className="siegel" style={{ "--seite": v.ergebnis.seite === undefined ? undefined : SEITENFARBEN[v.ergebnis.seite] } as CSSProperties}>
            {v.ergebnis.text}
          </p>
          <p>{v.ausgang}</p>
        </div>
      )}
      <footer>
        <p className="untertitel">{!amEnde && <span key={satz}>{satz}</span>}</p>
        <div className="pult">
          <button type="button" aria-label="Vorheriger Schritt" disabled={stand === 0} onClick={() => onSpringe(Math.max(0, nummer - (stand - nummer < 0.15 ? 1 : 0)))}>
            <Zeichen name="davor" />
          </button>
          <button type="button" className="haupt" ref={los} aria-label={laeuft ? "Pause" : amEnde ? "Noch einmal" : "Abspielen"} onClick={onSpiele}>
            <Zeichen name={laeuft ? "pause" : "hilfe"} />
          </button>
          <button type="button" aria-label="Nächster Schritt" disabled={amEnde} onClick={() => onSpringe(nummer + 1)}>
            <Zeichen name="danach" />
          </button>
          <input
            type="range"
            min={0}
            max={zahl}
            step={0.01}
            value={stand}
            aria-label="Zeitleiste"
            aria-valuetext={`${schritt.zeit}: ${schritt.titel}`}
            onChange={(e) => onSpringe(e.target.valueAsNumber)}
          />
          <button type="button" aria-label="Ton" aria-pressed={ton} onClick={onTon}>
            <Zeichen name={ton ? "ton" : "stumm"} />
          </button>
          <button type="button" aria-label="Film schliessen" onClick={onZu}>
            <Zeichen name="zu" />
          </button>
        </div>
      </footer>
    </section>,
    document.body,
  );
}
