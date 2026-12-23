import type { SupabaseClient } from "@supabase/supabase-js";
import { type Marken, markenFuerNeues, mische, type Zeile } from "./mische";
import { ersetze, lies, markenVon, schreibe } from "./speicher";

/** Name in der Tabelle `eintraege` und Liste auf dem Gerät */
const LISTEN = { tour: "maply.touren", besuch: "maply.besucht", vorhaben: "maply.merkliste" } as const;
type Art = keyof typeof LISTEN;
const ARTEN = Object.keys(LISTEN) as Art[];

/** Mit welchem Konto dieses Gerät zuletzt abgeglichen hat und bis wohin. Bleibt nach dem Abmelden stehen. */
const STAND = "maply.abgleich";
const stand = () => lies<string>(STAND) as { konto?: string; bis?: string };
const ANFANG = "2000-01-01T00:00:00Z";
/** Zwei Geräte zugleich: Eine Zeile kann etwas später sichtbar werden, als ihr Zeitpunkt sagt. */
const UEBERLAPPUNG = 60_000;
/** Supabase liefert höchstens 1000 Zeilen auf einmal. */
const SEITE = 500;
const PAKET = 100;

const allein = <T>(tu: () => Promise<T>) => navigator.locks.request("maply-abgleich", tu);

/** Liegen hier Einträge, die zu einem anderen Konto gehören? */
export const istFremd = (konto: string) =>
  ![undefined, konto].includes(stand().konto) && ARTEN.some((a) => Object.keys(lies(LISTEN[a])).length > 0);

/** Ordnet dieses Gerät dem Konto zu. Mit `leeren` verschwindet vorher, was hier liegt. */
export const verbinde = (konto: string, leeren = false) =>
  allein(async () => {
    if (stand().konto === konto) return;
    for (const art of ARTEN) {
      const werte = leeren ? {} : lies(LISTEN[art]);
      ersetze(LISTEN[art], werte, markenFuerNeues(werte, lies<number>(markenVon(LISTEN[art]))));
    }
    schreibe(STAND, { konto, bis: ANFANG });
  });

/** Holt Neues aus dem Konto und schickt Änderungen hin. Ergibt, wie viele Einträge das Konto ablehnt. */
export const gleicheAb = (sb: SupabaseClient, konto: string) =>
  allein(async () => {
    await hole(sb, konto);
    const zeilen = ARTEN.flatMap((art) => {
      const werte = lies(LISTEN[art]);
      return Object.entries(lies<number>(markenVon(LISTEN[art]))).map(([id, ms]) => ({
        besitzer: konto,
        art,
        id,
        wert: werte[id] ?? null,
        geaendert: new Date(ms).toISOString(),
      }));
    });
    let abgelehnt = 0;
    for (let i = 0; i < zeilen.length; i += PAKET) abgelehnt += await schicke(sb, zeilen.slice(i, i + PAKET));
    return abgelehnt;
  });

async function hole(sb: SupabaseClient, konto: string) {
  let ab = new Date(Date.parse(stand().bis ?? ANFANG) - UEBERLAPPUNG).toISOString();
  for (;;) {
    const { data, error } = await sb
      .from("eintraege")
      .select("art,id,wert,geaendert,gespeichert")
      .eq("besitzer", konto)
      .gte("gespeichert", ab)
      .order("gespeichert")
      .limit(SEITE);
    if (error) throw error;
    if (!data.length) return;
    for (const art of ARTEN) {
      const neu = data.filter((z) => z.art === art) as Zeile[];
      if (!neu.length) continue;
      const { werte, marken } = mische(lies(LISTEN[art]), lies<number>(markenVon(LISTEN[art])), neu);
      ersetze(LISTEN[art], werte, marken);
    }
    ab = data[data.length - 1].gespeichert;
    schreibe(STAND, { konto, bis: ab });
    if (data.length < SEITE) return;
  }
}

type Sendung = { besitzer: string; art: Art; id: string; wert: unknown; geaendert: string };

async function schicke(sb: SupabaseClient, zeilen: Sendung[]): Promise<number> {
  const { error } = await sb.from("eintraege").upsert(zeilen, { onConflict: "besitzer,art,id" });
  if (!error) {
    for (const art of ARTEN) {
      const marken: Marken = lies(markenVon(LISTEN[art]));
      // Wer während des Abgleichs weiterarbeitet, hat schon wieder eine neuere Marke.
      for (const z of zeilen) if (z.art === art && marken[z.id] === Date.parse(z.geaendert)) delete marken[z.id];
      schreibe(markenVon(LISTEN[art]), marken);
    }
    return 0;
  }
  // 22… und 23514: Der Inhalt passt nicht. Dann soll ein einzelner Eintrag die übrigen nicht aufhalten.
  if (!/^(22...|23514)$/.test(error.code)) throw error;
  if (zeilen.length === 1) {
    console.error("Vom Konto abgelehnt", zeilen[0].art, zeilen[0].id, error);
    return 1;
  }
  const mitte = zeilen.length >> 1;
  return (await schicke(sb, zeilen.slice(0, mitte))) + (await schicke(sb, zeilen.slice(mitte)));
}

/** Löscht das Konto samt Einträgen. Was auf diesem Gerät liegt, bleibt. */
export const loescheKonto = (sb: SupabaseClient) =>
  allein(async () => {
    const { error } = await sb.rpc("konto_loeschen");
    if (error) throw error;
    localStorage.removeItem(STAND);
    await sb.auth.signOut({ scope: "local" });
  });

/** Alles, was die Person selbst eingegeben hat. Die Anmeldung gehört nicht in eine Datei. */
export const alleDaten = () => ({
  app: "Maply",
  erstellt: new Date().toISOString(),
  ...Object.fromEntries(
    [...Object.values(LISTEN), "maply.land", "maply.auswahl", "maply.ausflug", "maply.entwurf", "maply.startort"].flatMap((s) => {
      const text = localStorage.getItem(s);
      if (!text) return [];
      try {
        return [[s.slice("maply.".length), JSON.parse(text)]];
      } catch {
        return [[s.slice("maply.".length), text]];
      }
    }),
  ),
});
