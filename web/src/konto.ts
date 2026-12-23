import type { SupabaseClient, User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { gleicheAb, istFremd, loescheKonto, verbinde } from "./abgleich";
import { APP } from "./geraet";
import { GEAENDERT } from "./speicher";

const ADRESSE: string = import.meta.env.VITE_SUPABASE_URL ?? "";
const SCHLUESSEL: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
/** Ohne Supabase-Projekt gibt es kein Konto, alles andere läuft gleich. Einrichten: docs/SUPABASE.md */
/** In der App noch nicht: Google verbietet die Anmeldung in eingebetteten Ansichten. */
export const EINGERICHTET = !APP && Boolean(ADRESSE && SCHLUESSEL);

export const ANBIETER = { google: "Google", github: "GitHub" } as const;
export type Anbieter = keyof typeof ANBIETER;

const SITZUNG = "maply.konto";
const hatSitzung = () => {
  try {
    return localStorage.getItem(SITZUNG) !== null;
  } catch {
    return false;
  }
};

/** Womit Google oder GitHub zurückkommt: `?code=…` oder, nach einem Abbruch, `?error=…` */
const antwort = new URLSearchParams(location.search || location.hash.slice(1));
export const ZURUECK = EINGERICHTET && (antwort.has("code") || antwort.has("error"));
const raeumeAdresse = () => history.replaceState(null, "", location.pathname);
const FEHLGESCHLAGEN = "Die Anmeldung hat nicht geklappt. Versuche es noch einmal.";
const NICHT_ERREICHBAR = "Das Konto ist gerade nicht erreichbar. Versuche es später noch einmal.";

let klient: Promise<SupabaseClient> | undefined;
const lade = () => {
  klient ??= import("./supabase").then((m) => m.erstelle(ADRESSE, SCHLUESSEL, SITZUNG));
  // Ohne Empfang soll der nächste Versuch wieder laden.
  klient.catch(() => (klient = undefined));
  return klient;
};

/** Welche Anmeldungen im Supabase-Projekt eingeschaltet sind */
export async function ladeAnbieter(signal: AbortSignal): Promise<Anbieter[]> {
  const r = await fetch(`${ADRESSE}/auth/v1/settings`, { headers: { apikey: SCHLUESSEL }, signal });
  if (!r.ok) throw new Error(`Supabase antwortet mit ${r.status}`);
  const { external } = await r.json();
  return (Object.keys(ANBIETER) as Anbieter[]).filter((a) => external?.[a]);
}

export function useKonto() {
  const [person, setPerson] = useState<User>();
  const [fremd, setFremd] = useState(false);
  const [lauf, setLauf] = useState<"ruht" | "laeuft" | "wartet">("laeuft");
  const [zuletzt, setZuletzt] = useState<Date>();
  const [abgelehnt, setAbgelehnt] = useState(0);
  const [meldung, setMeldung] = useState("");
  /** Zählt hoch, wenn die Frage nach fremden Einträgen beantwortet ist. */
  const [antworten, setAntworten] = useState(0);

  const scheitert = (text: string) => (e: unknown) => {
    console.error("Konto", e);
    setMeldung(text);
  };

  useEffect(() => {
    if (!EINGERICHTET) return;
    if (antwort.has("error")) {
      console.error("Anmeldung", antwort.get("error"), antwort.get("error_description"));
      setMeldung(antwort.get("error") === "access_denied" ? "Die Anmeldung wurde abgebrochen." : FEHLGESCHLAGEN);
      raeumeAdresse();
    }
    if (!hatSitzung() && !antwort.has("code")) return;
    let ab = () => {};
    let weg = false;
    lade()
      .then(async (sb) => {
        const { error } = await sb.auth.initialize();
        if (weg) return;
        ab = sb.auth.onAuthStateChange((_, sitzung) => setPerson(sitzung?.user)).data.subscription.unsubscribe;
        if (new URLSearchParams(location.search).has("code")) raeumeAdresse();
        if (error && antwort.has("code") && !hatSitzung()) scheitert(FEHLGESCHLAGEN)(error);
        // Ohne Empfang lässt sich eine alte Sitzung nicht erneuern. Supabase holt das später selbst nach.
        if (!(await sb.auth.getSession()).data.session) setLauf("wartet");
      })
      .catch((e) => {
        scheitert(antwort.has("code") ? FEHLGESCHLAGEN : "")(e);
        setLauf("wartet");
      });
    return () => {
      weg = true;
      ab();
    };
  }, []);

  const id = person?.id;
  useEffect(() => {
    if (!id) return;
    if (istFremd(id)) return setFremd(true);
    setFremd(false);
    let uhr = 0;
    let laeuft = false;
    let nochmal = false;
    let weg = false;
    const los = async () => {
      clearTimeout(uhr);
      if (weg) return;
      if (laeuft) {
        nochmal = true;
        return;
      }
      laeuft = true;
      setLauf("laeuft");
      try {
        await verbinde(id);
        setAbgelehnt(await gleicheAb(await lade(), id));
        setZuletzt(new Date());
        setLauf("ruht");
      } catch (e) {
        console.error("Abgleich", e);
        setLauf("wartet");
      }
      laeuft = false;
      if (nochmal) {
        nochmal = false;
        los();
      }
    };
    // Mehrere Änderungen kurz nacheinander gehen zusammen hinaus.
    const bald = (e: Event) => {
      if ((e as CustomEvent).detail) return;
      clearTimeout(uhr);
      uhr = window.setTimeout(los, 1500);
      setLauf("laeuft");
    };
    los();
    window.addEventListener(GEAENDERT, bald);
    window.addEventListener("online", los);
    // Beim Zurückkommen holt es Neues, beim Weggehen schickt es das Letzte noch hinaus.
    document.addEventListener("visibilitychange", los);
    return () => {
      weg = true;
      clearTimeout(uhr);
      window.removeEventListener(GEAENDERT, bald);
      window.removeEventListener("online", los);
      document.removeEventListener("visibilitychange", los);
    };
  }, [id, antworten]);

  return {
    person,
    /** Auch wahr, wenn sich die Sitzung ohne Empfang noch nicht erneuern liess. Dann fehlt `person`. */
    angemeldet: Boolean(person) || hatSitzung(),
    fremd,
    lauf,
    zuletzt,
    abgelehnt,
    meldung,
    /** Führt weg von Maply und danach wieder zurück. */
    anmelden: (provider: Anbieter) => {
      setMeldung("");
      return lade()
        .then((sb) =>
          sb.auth.signInWithOAuth({
            provider,
            options: { redirectTo: location.origin + import.meta.env.BASE_URL, queryParams: { prompt: "select_account" } },
          }),
        )
        .then(({ error }) => {
          if (error) throw error;
        })
        .catch(scheitert(NICHT_ERREICHBAR));
    },
    abmelden: () =>
      lade()
        .then((sb) => sb.auth.signOut({ scope: "local" }))
        .then(() => setPerson(undefined))
        .catch(scheitert(NICHT_ERREICHBAR)),
    loeschen: () =>
      lade()
        .then(loescheKonto)
        .then(() => {
          setPerson(undefined);
          setMeldung("Dein Konto ist gelöscht. Auf diesem Gerät liegt noch alles.");
        })
        .catch(scheitert("Das Konto liess sich nicht löschen. Versuche es später noch einmal.")),
    /** Einträge eines anderen Kontos mitnehmen oder vom Gerät entfernen */
    entscheide: (mitnehmen: boolean) =>
      verbinde(id!, !mitnehmen)
        .then(() => setAntworten((n) => n + 1))
        .catch(scheitert("Das hat nicht geklappt. Versuche es noch einmal.")),
  };
}
export type Konto = ReturnType<typeof useKonto>;
