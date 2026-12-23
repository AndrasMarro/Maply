import type { Map as MapLibre } from "maplibre-gl";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { Duell, Truppe } from "./Duell";
import { filmrand, Kino } from "./Kino";
import { gefecht, schalteTon, signal, tonAn, trommel } from "./klang";
import { Kraefte, Legende } from "./Legende";
import { legeAlteKarte } from "./schlachtkarte";
import { staerkeText } from "./schlachtfeld";
import { lies, schreibe } from "./speicher";
import { type Eintrag, ladeVerlauf, SEITENFARBEN, starteVerlauf, type Verlauf } from "./verlauf";
import { titel, type Wanderung } from "./wanderungen";
import { Zeichen } from "./Zeichen";
import { Zurueck } from "./Zurueck";

const SCHLUESSEL = "maply-schlachtkarte";

/** So lange braucht man ungefähr, um den Text zu lesen. */
const sekunden = (text: string) => 2 + text.split(" ").length / 3.3;

type Props = {
  eintrag: Eintrag;
  karte?: MapLibre;
  routen?: Wanderung[] | "fehler";
  /** Nichts liegt darüber, der Verlauf darf die Karte benutzen */
  aktiv: boolean;
  onRouten: () => void;
  onWanderung: (w: Wanderung) => void;
  onZurueck: () => void;
};

export function Verlaufsseite({ eintrag, karte, routen, aktiv, onRouten, onWanderung, onZurueck }: Props) {
  const [verlauf, setVerlauf] = useState<Verlauf | "fehler">();
  /** Zählt die Schritte, 2,5 ist die Mitte des dritten */
  const [stand, setStand] = useState(0);
  const [begonnen, setBegonnen] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [duell, setDuell] = useState(true);
  const [kino, setKino] = useState(false);
  const [alt, setAlt] = useState(() => lies(SCHLUESSEL).alt !== false);
  const [ton, setTon] = useState(tonAn);
  const film = useRef<ReturnType<typeof starteVerlauf>>(undefined);
  const lage = useRef({ zieht: false, tobt: false });

  const lade = () => {
    setVerlauf(undefined);
    ladeVerlauf(eintrag.id).then(setVerlauf, (e) => {
      console.error("Verlauf", e);
      setVerlauf("fehler");
    });
    if (routen === "fehler") onRouten();
  };
  useEffect(lade, [eintrag.id]);

  const v = typeof verlauf === "object" && Array.isArray(routen) ? verlauf : undefined;
  useEffect(() => {
    if (!v || !karte || !aktiv) return;
    const neu = starteVerlauf(karte, v, routen as Wanderung[], kino ? filmrand : undefined);
    neu.zeige(stand, laeuft);
    film.current = neu;
    return () => {
      film.current = undefined;
      neu.beende();
    };
  }, [v, karte, aktiv, kino]);
  useEffect(() => {
    if (film.current) lage.current = film.current.zeige(stand, laeuft);
  }, [stand, laeuft]);
  useEffect(() => {
    if (v && karte && aktiv && alt) return legeAlteKarte(karte);
  }, [v, karte, aktiv, alt]);

  // Jede Sekunde ein Takt: Trommeln auf dem Marsch, Geschütze im Gefecht
  useEffect(() => {
    if (!laeuft || !ton || !aktiv) return;
    const uhr = setInterval(() => {
      if (lage.current.tobt) gefecht();
      else if (lage.current.zieht) trommel();
    }, 1000);
    return () => clearInterval(uhr);
  }, [laeuft, ton, aktiv]);

  useEffect(() => {
    if (!laeuft || !v || !aktiv) return;
    let vorher = performance.now();
    let bild = requestAnimationFrame(function weiter(jetzt) {
      // Nach einer Pause im Hintergrund nicht springen. Der erste Takt kann vor dem Klick liegen.
      const vergangen = Math.max(0, Math.min(100, jetzt - vorher)) / 1000;
      vorher = jetzt;
      setStand((s) => {
        const schritt = v.schritte[Math.floor(s)];
        return schritt ? Math.min(v.schritte.length, s + vergangen / sekunden(schritt.text)) : s;
      });
      bild = requestAnimationFrame(weiter);
    });
    return () => cancelAnimationFrame(bild);
  }, [laeuft, v, aktiv]);

  const zahl = v?.schritte.length ?? 0;
  const amEnde = zahl > 0 && stand >= zahl;
  useEffect(() => {
    if (amEnde) setLaeuft(false);
  }, [amEnde]);

  const nummer = Math.min(Math.floor(stand), zahl - 1);
  useEffect(() => {
    if (laeuft) signal();
  }, [nummer, laeuft]);
  useEffect(() => {
    if (amEnde) signal(true);
  }, [amEnde]);
  const schliesseKino = useCallback(() => setKino(false), []);
  const wechsleTon = () => {
    schalteTon(!ton);
    setTon(!ton);
  };
  const schritt = v?.schritte[nummer];
  const springe = (zu: number) => {
    setBegonnen(true);
    setStand(zu);
  };
  const spiele = () => {
    setBegonnen(true);
    if (amEnde) setStand(0);
    setLaeuft(!laeuft);
  };
  const strecke = Array.isArray(routen) ? routen.find((w) => w.id === schritt?.wanderung) : undefined;
  const dabei = v && schritt ? Object.keys(schritt.wege).map((id) => ({ id, ...v.einheiten[id] })) : [];

  return (
    <article className="ortskarte verlauf" aria-labelledby="verlauf-titel" tabIndex={-1}>
      <Zurueck onClick={onZurueck} />
      <h2 id="verlauf-titel">{eintrag.titel}</h2>
      {verlauf === "fehler" || routen === "fehler" ? (
        <p role="alert" className="warnung">
          Der Verlauf liess sich nicht laden. Prüf deine Verbindung.{" "}
          <button type="button" className="textknopf" onClick={lade}>
            Noch einmal versuchen
          </button>
        </p>
      ) : !v || !schritt ? (
        <p role="status">Verlauf wird geladen …</p>
      ) : (
        <>
          {duell && aktiv && (
            <Duell
              eintrag={eintrag}
              v={v}
              onFilm={() => {
                setKino(true);
                spiele();
              }}
              onLos={spiele}
              onZu={() => setDuell(false)}
            />
          )}
          {kino && aktiv && (
            <Kino
              eintrag={eintrag}
              v={v}
              stand={stand}
              laeuft={laeuft}
              alt={alt}
              ton={ton}
              onSpiele={spiele}
              onSpringe={springe}
              onTon={wechsleTon}
              onZu={schliesseKino}
            />
          )}
          <div className="steuerung">
            <button type="button" aria-label="Vorheriger Schritt" disabled={nummer === 0} onClick={() => springe(nummer - 1)}>
              ‹
            </button>
            <button type="button" className="abspielen" onClick={spiele}>
              {laeuft ? "Pause" : amEnde ? "Noch einmal" : begonnen ? "Weiter" : "Abspielen"}
            </button>
            <button type="button" aria-label="Nächster Schritt" disabled={nummer === zahl - 1} onClick={() => springe(nummer + 1)}>
              ›
            </button>
            <input
              type="range"
              min={0}
              max={zahl}
              step={0.01}
              value={stand}
              aria-label="Zeitleiste"
              aria-valuetext={`${schritt.zeit}: ${schritt.titel}`}
              onChange={(e) => springe(e.target.valueAsNumber)}
            />
          </div>
          <div className="filmknoepfe">
            <button type="button" className="knopf" onClick={() => setKino(true)}>
              <Zeichen name="gross" gross={18} />
              Vollbild
            </button>
            <label className="chip">
              <input
                type="checkbox"
                checked={alt}
                onChange={() => {
                  schreibe(SCHLUESSEL, { alt: !alt });
                  setAlt(!alt);
                }}
              />
              Alte Karte
            </label>
            <label className="chip">
              <input type="checkbox" checked={ton} onChange={wechsleTon} />
              Ton
            </label>
          </div>
          {!begonnen && <p>{v.einleitung}</p>}
          {begonnen && (
            <section className="schritt" aria-live="polite">
              <p className="leise">
                {schritt.zeit} · Schritt {nummer + 1} von {zahl}
              </p>
              <h3>{schritt.titel}</h3>
              <p>{schritt.text}</p>
              {schritt.ungefaehr && (
                <p className="ungefaehr">
                  <strong>Ungefähr:</strong> {schritt.ungefaehr}
                </p>
              )}
              {amEnde && (
                <>
                  <p
                    className="siegel"
                    style={{ "--seite": v.ergebnis.seite === undefined ? undefined : SEITENFARBEN[v.ergebnis.seite] } as CSSProperties}
                  >
                    {v.ergebnis.text}
                  </p>
                  <h3>Und danach?</h3>
                  <p>{v.ausgang}</p>
                </>
              )}
            </section>
          )}
          {begonnen && (
            <>
              {strecke && (
                <button type="button" className="knopf" onClick={() => onWanderung(strecke)}>
                  Hier wandern: {titel(strecke)}
                </button>
              )}
              <ul className="dabei" aria-label="Wer dabei ist">
                {dabei.map((e) => (
                  <li key={e.id}>
                    <Truppe einheit={e} />
                    <span>
                      {e.name}
                      {schritt.geschlagen?.includes(e.id) && <em>unterliegt</em>}
                      <small>{[staerkeText(e, schritt.mann?.[e.id] ?? e.mann), e.staerke].filter(Boolean).join(", ")}</small>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="leise">
                Quellen:{" "}
                {schritt.quellen.map((q, i) => (
                  <span key={q}>
                    {i > 0 && "; "}
                    <a href={v.quellen[q].url} target="_blank" rel="noopener">
                      {v.quellen[q].name}
                    </a>
                  </span>
                ))}
                . Pfeile mit gestricheltem Rand sind geschätzt, die anderen folgen der heutigen Wanderroute.
              </p>
            </>
          )}
          <h3>Kräfte und Legende</h3>
          <Kraefte v={v} />
          <Legende v={v} alt={alt} />
          <h3>Alle Schritte</h3>
          <ol className="liste schritte">
            {v.schritte.map((s, i) => (
              <li key={s.titel}>
                <button
                  type="button"
                  aria-current={begonnen && i === nummer ? "step" : undefined}
                  onClick={(e) => {
                    springe(i);
                    e.currentTarget.closest("article")?.scrollIntoView();
                  }}
                >
                  <span>
                    {s.titel}
                    <small>{s.zeit}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </article>
  );
}
