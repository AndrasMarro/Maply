import { useEffect, useRef, useState } from "react";
import { clean_track, encode_line } from "./core/core";
import { APP, beendeDienst, neuePunkte, starteDienst } from "./geraet";
import { dekodiere, type Punkt } from "./laden";
import { type Fix, leereSpur, liesSpur, sichere } from "./spur";

const SCHLUESSEL = "maply.aufnahme";
/** Kam so lange kein Punkt mehr, ging das Beenden vergessen. */
const VERGESSEN = 12 * 3_600_000;
/** So oft rechnen Anzeige und Karte neu. */
const TAKT = 5000;

/** Mit `ende` wartet die Aufnahme darauf, ausgewertet zu werden. */
type Lauf = {
  beginn: number;
  ende?: number;
  /** Kennung der Tour, der man folgt */
  tour?: string;
  /** Ladestand in Prozent */
  akku?: number;
  akkuEnde?: number;
};

export type Live = {
  meter: number;
  /** Sekunden ohne Pausen */
  bewegt: number;
  /** Meter ohne Signal */
  luecke: number;
  linie: Punkt[];
  zuletzt: number;
  genau: number;
};

function liesLauf(): Lauf | undefined {
  try {
    const l = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? "null");
    return Number.isFinite(l?.beginn) ? l : undefined;
  } catch {
    return undefined;
  }
}

/** Warum der Dienst der App nicht startet */
const DIENSTFEHLER: Record<string, string> = {
  erlaubnis: "Maply darf deinen Standort nicht sehen. Erlaube ihn in den Einstellungen des Handys unter Apps, Maply, Berechtigungen.",
  ungenau: "Maply bekommt nur deinen ungefähren Standort. Erlaube in den Einstellungen des Handys den genauen Standort.",
  aus: "Der Standort ist auf diesem Handy ausgeschaltet. Schalte ihn ein und starte neu.",
};

/** Kennt nur Chrome. */
const ladestand = async () => {
  const akku = await (navigator as { getBattery?: () => Promise<{ level: number }> }).getBattery?.().catch(() => undefined);
  return akku && Math.round(akku.level * 100);
};

/**
 * Nimmt den Weg auf, im Browser solange Maply sichtbar ist, in der App auch bei gesperrtem Bildschirm. Jeder
 * Punkt wird sofort gesichert, nach einem Neuladen läuft die Aufnahme weiter.
 */
export function useAufnahme(kernBereit: boolean) {
  const [lauf, setLauf] = useState(liesLauf);
  /** Der Beginn der Aufnahme, deren Punkte im Speicher liegen */
  const [geladen, setGeladen] = useState<number>();
  const [live, setLive] = useState<Live>();
  const [wach, setWach] = useState(true);
  const [meldung, setMeldung] = useState("");
  const [ungesichert, setUngesichert] = useState(false);
  const punkte = useRef<Fix[]>([]);
  const beginn = lauf?.beginn;
  const laeuft = Boolean(lauf && !lauf.ende);

  const setze = (neu?: Lauf) => {
    setLauf(neu);
    try {
      if (neu) localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
      else localStorage.removeItem(SCHLUESSEL);
    } catch (e) {
      console.error("Aufnahme", e);
      setUngesichert(true);
    }
  };

  // Ein zweites Fenster hat die Aufnahme gestartet oder beendet.
  useEffect(() => {
    const neu = (e: StorageEvent) => e.key === SCHLUESSEL && setLauf(liesLauf());
    window.addEventListener("storage", neu);
    return () => window.removeEventListener("storage", neu);
  }, []);

  useEffect(() => {
    punkte.current = [];
    setLive(undefined);
    if (!beginn) return;
    let gilt = true;
    liesSpur()
      .catch((e) => {
        console.error("Aufnahme", e);
        setUngesichert(true);
        return [] as Fix[];
      })
      .then((alt) => {
        if (!gilt) return;
        punkte.current = alt.filter(([zeit]) => zeit * 1000 >= beginn);
        const zuletzt = (punkte.current.at(-1)?.[0] ?? beginn / 1000) * 1000;
        const stand = liesLauf();
        if (stand && !stand.ende && Date.now() - zuletzt > VERGESSEN) {
          setze({ ...stand, ende: zuletzt });
          setMeldung("Diese Aufnahme lief noch. Sie endet jetzt beim letzten bekannten Punkt.");
        }
        setGeladen(beginn);
      });
    return () => {
      gilt = false;
    };
  }, [beginn]);

  const rechne = () => {
    const letzter = punkte.current.at(-1);
    if (!kernBereit || !letzter || document.hidden) return;
    const spur = clean_track(Float64Array.from(punkte.current.flat()));
    const { dist, lonlat } = spur;
    setLive({
      meter: dist.at(-1) ?? 0,
      bewegt: spur.moving_s,
      luecke: spur.gap_m,
      linie: lonlat.length ? dekodiere(encode_line(lonlat, 4)) : [],
      zuletzt: letzter[0] * 1000,
      genau: letzter[3],
    });
    spur.free();
  };
  const rechner = useRef(rechne);
  rechner.current = rechne;

  useEffect(() => {
    if (!beginn || geladen !== beginn) return;
    rechner.current();
    if (!laeuft) return;
    const uhr = setInterval(() => rechner.current(), TAKT);
    if (APP) {
      const halt = folgeDienst(beginn);
      return () => {
        clearInterval(uhr);
        halt();
      };
    }
    const nummer = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        // Die Uhr des Geräts und nicht `timestamp`: Manche GPS-Empfänger melden ein falsches Datum.
        const fix: Fix = [Date.now() / 1000, c.longitude, c.latitude, c.accuracy, c.altitude ?? Number.NaN];
        punkte.current.push(fix);
        setMeldung("");
        if (punkte.current.length === 1) rechner.current();
        sichere(fix).then(
          () => setUngesichert(false),
          (e) => {
            console.error("Aufnahme", e);
            setUngesichert(true);
          },
        );
      },
      (e) => {
        console.warn("GPS", e.message);
        if (e.code === e.PERMISSION_DENIED) {
          setMeldung("Maply darf deinen Standort nicht sehen. Erlaube ihn in den Einstellungen des Browsers und starte neu.");
          if (!punkte.current.length) verwerfe();
        } else if (!punkte.current.length) setMeldung("Noch kein GPS-Signal. Geh ins Freie oder ans Fenster.");
      },
      { enableHighAccuracy: true, maximumAge: 0 },
    );
    return () => {
      clearInterval(uhr);
      navigator.geolocation.clearWatch(nummer);
    };
  }, [beginn, geladen, laeuft, kernBereit]);

  /** In der App schreibt ein Dienst die Punkte auf. Hier wird er gestartet und mitgelesen, solange man hinschaut. */
  const folgeDienst = (beginn: number) => {
    let gilt = true;
    /** Nach jedem Wegschauen neu fragen: Manche Handys beenden Dienste, und neu starten darf ihn nur die offene App. */
    let gestartet = false;
    (async () => {
      for (; gilt; await new Promise((weiter) => setTimeout(weiter, 1000))) {
        if (document.hidden) {
          gestartet = false;
          continue;
        }
        try {
          if (!gestartet) await starteDienst(beginn);
          gestartet = true;
        } catch (e) {
          const grund = (e as { message?: string })?.message ?? String(e);
          console.warn("Aufnahme", grund);
          if (!gilt) return;
          setMeldung(DIENSTFEHLER[grund] ?? "Die Aufnahme lässt sich nicht starten. Öffne Maply neu.");
          if (!punkte.current.length) return void verwerfe();
          // Den Standort schaltet man leicht wieder ein, dann geht es von selbst weiter.
          if (grund === "aus") continue;
          return;
        }
        const neu = await neuePunkte().catch((e) => {
          console.error("Aufnahme", e);
          return [] as Fix[];
        });
        // Nicht nach `gilt` fragen: Diese Punkte gelten als gelesen und kämen kein zweites Mal.
        if (!neu.length || liesLauf()?.beginn !== beginn) continue;
        const erste = !punkte.current.length;
        punkte.current.push(...neu);
        setMeldung("");
        // Nach dem Entsperren kommen viele auf einmal, dann soll die Anzeige nicht auf den Takt warten.
        if (erste || neu.length > 5) rechner.current();
      }
    })();
    return () => {
      gilt = false;
    };
  };

  // Beendet, verworfen oder vergessen: Ohne Aufnahme darf kein Dienst weiterlaufen.
  useEffect(() => {
    if (APP && !laeuft) beendeDienst().catch((e) => console.error("Aufnahme", e));
  }, [laeuft]);

  // Der Bildschirm muss an bleiben, sonst bekommt die Seite kein GPS. Beim Wegschalten verfällt die Bitte.
  useEffect(() => {
    if (!laeuft || APP) return;
    let sperre: WakeLockSentinel | undefined;
    let gilt = true;
    const bitte = async () => {
      if (document.hidden) return;
      try {
        const neu = await navigator.wakeLock.request("screen");
        if (!gilt) return void neu.release();
        sperre = neu;
        setWach(true);
        neu.addEventListener("release", () => gilt && !document.hidden && setWach(false));
      } catch (e) {
        console.warn("Bildschirm", e);
        if (gilt) setWach(false);
      }
    };
    bitte();
    document.addEventListener("visibilitychange", bitte);
    return () => {
      gilt = false;
      document.removeEventListener("visibilitychange", bitte);
      sperre?.release();
    };
  }, [laeuft]);

  const verwerfe = () => {
    setze();
    return leereSpur().catch((e) => console.error("Aufnahme", e));
  };

  return {
    lauf,
    laeuft,
    live,
    wach,
    meldung,
    ungesichert,
    punkte: () => Float64Array.from(punkte.current.flat()),
    async starte(tour?: string) {
      setMeldung("");
      if (!APP && !navigator.geolocation) return setMeldung("Dieser Browser gibt keinen Standort heraus.");
      await leereSpur().catch(() => setUngesichert(true));
      const akku = await ladestand();
      setze({ beginn: Date.now(), tour, akku });
      // Bittet den Browser, die Punkte bei Platzmangel nicht zu löschen.
      navigator.storage?.persist?.().catch(() => {});
    },
    async beende() {
      const akkuEnde = await ladestand();
      rechner.current();
      if (lauf) setze({ ...lauf, ende: Date.now(), akkuEnde });
    },
    weiter: () => lauf && setze({ ...lauf, ende: undefined }),
    /** Auch nach dem Speichern der Tour, dann sind die rohen Punkte überflüssig. */
    verwerfe,
  };
}
export type Aufzeichnung = ReturnType<typeof useAufnahme>;
