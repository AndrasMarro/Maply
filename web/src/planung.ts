import { useEffect, useState } from "react";
import { along } from "./core/core";
import { type Fussweg, fusswegDurch } from "./fussweg";
import { istWegpunkt, type Tour, type Wegpunkt } from "./touren";

const SCHLUESSEL = "maply.entwurf";
/** So viele Stellen nehmen die Dienste für die Wegsuche an. */
export const HOECHSTENS = 40;

type Entwurf = { punkte: Wegpunkt[]; name: string; /** Kennung der gespeicherten Tour, die gerade geändert wird */ id?: string };
/** Mit der Kennung, sonst überschriebe die neue Route die Tour, die vorher offen war. */
const LEER: Entwurf = { punkte: [], name: "", id: undefined };

function lies(): Entwurf {
  try {
    const g = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "null");
    if (!Array.isArray(g?.punkte) || !g.punkte.every(istWegpunkt)) return LEER;
    return {
      punkte: g.punkte.slice(0, HOECHSTENS),
      name: typeof g.name === "string" ? g.name : "",
      id: typeof g.id === "string" ? g.id : undefined,
    };
  } catch {
    return LEER;
  }
}

/** Die Route, an der man gerade arbeitet. Sie übersteht ein Neuladen. */
export function usePlanung(bereit: boolean) {
  const [entwurf, setEntwurf] = useState(lies);
  const [verlauf, setVerlauf] = useState<Entwurf[]>([]);
  const [weg, setWeg] = useState<Fussweg>();
  const [zustand, setZustand] = useState<"ruht" | "sucht" | "fehler">("ruht");
  const [versuch, setVersuch] = useState(0);
  const { punkte } = entwurf;

  useEffect(() => {
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(entwurf));
    } catch {
      // Dann gilt der Entwurf nur für diesen Besuch.
    }
  }, [entwurf]);

  useEffect(() => {
    if (!bereit || punkte.length < 2) {
      setWeg(undefined);
      setZustand("ruht");
      return;
    }
    let gilt = true;
    setZustand("sucht");
    // Wer schnell tippt, löst nur eine Suche aus. Bis dahin bleibt der alte Weg stehen.
    const warten = setTimeout(() => {
      fusswegDurch(punkte).then(
        (w) => {
          if (!gilt) return;
          setWeg(w);
          setZustand("ruht");
        },
        (e) => {
          if (!gilt) return;
          console.error("Wegsuche", e);
          setWeg(undefined);
          setZustand("fehler");
        },
      );
    }, 300);
    return () => {
      gilt = false;
      clearTimeout(warten);
    };
  }, [bereit, punkte, versuch]);

  const aendere = (neu: Partial<Entwurf>) => {
    setVerlauf((v) => [...v.slice(-49), entwurf]);
    setEntwurf({ ...entwurf, ...neu });
  };

  return {
    ...entwurf,
    weg,
    zustand,
    voll: punkte.length >= HOECHSTENS,
    kannZurueck: verlauf.length > 0,
    /** Hinten anfügen, oder dazwischen, wenn die Stelle auf der Route liegt */
    dazu(p: Wegpunkt, aufRoute = false) {
      if (punkte.length >= HOECHSTENS) return;
      let i = punkte.length;
      if (aufRoute && weg?.abschnitte.length === punkte.length) {
        const [, ab] = along(Float64Array.from(weg.linie.flat()), Float64Array.of(p.lon, p.lat), 500);
        const danach = weg.abschnitte.findIndex((m) => m > ab);
        if (danach > 0) i = danach;
      }
      aendere({ punkte: punkte.toSpliced(i, 0, p) });
    },
    versetze: (i: number, p: Wegpunkt) => aendere({ punkte: punkte.with(i, p) }),
    entferne: (i: number) => aendere({ punkte: punkte.toSpliced(i, 1) }),
    kehreUm: () => aendere({ punkte: punkte.toReversed() }),
    zumStart: () => aendere({ punkte: [...punkte, punkte[0]] }),
    beginneNeu: () => aendere(LEER),
    benenne: (name: string) => setEntwurf({ ...entwurf, name }),
    nochmal: () => setVersuch(versuch + 1),
    zurueck() {
      const vorher = verlauf.at(-1);
      if (!vorher) return;
      setVerlauf(verlauf.slice(0, -1));
      setEntwurf(vorher);
    },
    /** Eine vorgeschlagene Route zum Anpassen übernehmen */
    uebernimm: (punkte: Wegpunkt[], name: string) => aendere({ punkte, name, id: undefined }),
    /** Eine gespeicherte Tour zum Ändern öffnen */
    oeffne: ({ w, punkte }: Tour) => aendere({ punkte: punkte ?? [], name: w.name ?? "", id: w.id }),
  };
}
export type Planung = ReturnType<typeof usePlanung>;
