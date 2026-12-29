import { useEffect, useState } from "react";
import type { Ort } from "./orte";
import { artikelLink, useArtikel } from "./wikipedia";

export type Foto = { quelle: string; titel: string; urheber: string; lizenz: string; seite: string };
export type Abschnitt = { titel?: string; text: string };

const COMMONS = "https://commons.wikimedia.org";

async function frage<T>(basis: string, angaben: Record<string, string>, signal: AbortSignal): Promise<T[]> {
  const p = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...angaben });
  const antwort = await fetch(`${basis}/w/api.php?${p}`, { signal });
  if (!antwort.ok) throw new Error(`Wikipedia: HTTP ${antwort.status}`);
  // Überlastet antwortet die Suche mit Status 200 und einer Fehlermeldung.
  const { query, error } = await antwort.json();
  if (error) throw new Error(`Wikipedia: ${error.code}`);
  return query?.pages ?? [];
}

export const bildname = (datei: string) => datei.replace(/\.\w+$/, "").replaceAll("_", " ");
/** Direkt zur Bilddatei. Das geht ohne Suche, und die ist bei Wikimedia oft überlastet. */
export const commonsBild = (datei: string, breite = 330) =>
  `${COMMONS}/wiki/Special:FilePath/${encodeURIComponent(datei)}?width=${breite}`;
/** Die Seite nennt Urheber und Lizenz. */
export const commonsSeite = (datei: string) => `${COMMONS}/wiki/File:${encodeURIComponent(datei.replaceAll(" ", "_"))}`;
const alsText = (html = "") => new DOMParser().parseFromString(html, "text/html").body.textContent.trim();

type Bildseite = {
  index?: number;
  title: string;
  imageinfo?: {
    mime: string;
    width: number;
    height: number;
    thumburl: string;
    descriptionurl: string;
    url: string;
    extmetadata: Record<string, { value: string } | undefined>;
  }[];
};
const BILDANGABEN = {
  prop: "imageinfo",
  iiprop: "url|mime|size|extmetadata",
  iiextmetadatafilter: "Artist|LicenseShortName",
  iiurlwidth: "960",
};

/** Nur Fotos von Wikimedia Commons, die eine Lizenz nennen. Wappen, Pläne und Symbole fallen weg. */
const alsFotos = (seiten: Bildseite[]) =>
  seiten
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap(({ title, imageinfo }): Foto[] => {
      const b = imageinfo?.[0];
      const lizenz = b?.extmetadata.LicenseShortName?.value;
      if (!b || !lizenz || b.mime !== "image/jpeg" || Math.min(b.width, b.height) < 400) return [];
      if (!b.url.startsWith("https://upload.wikimedia.org/wikipedia/commons/")) return [];
      return [
        {
          quelle: b.thumburl,
          titel: bildname(title.replace(/^[^:]+:/, "")),
          urheber: alsText(b.extmetadata.Artist?.value) || "Urheber siehe Bildseite",
          lizenz,
          seite: b.descriptionurl,
        },
      ];
    });

/** Bei Seen und Skigebieten liegt der Punkt in der Mitte, die Fotos entstehen am Rand. */
const WEIT = ["natur", "ski", "aussicht"];

function ausArtikel(wiki: string, signal: AbortSignal) {
  const { basis, titel } = artikelLink(wiki);
  const angaben = { ...BILDANGABEN, generator: "images", gimlimit: "50", redirects: "1" };
  return frage<Bildseite>(basis, { ...angaben, titles: decodeURIComponent(titel) }, signal);
}

/** Das Bild, das schon auf der Kachel zu sehen war */
async function titelbild(wiki: string, signal: AbortSignal) {
  const { basis, titel } = artikelLink(wiki);
  const p = { prop: "pageimages", piprop: "name", redirects: "1", titles: decodeURIComponent(titel) };
  const [seite] = await frage<{ pageimage?: string }>(basis, p, signal);
  return bildname(seite?.pageimage ?? "");
}

/** Aufnahmen aus der Nähe. Diese Suche ist langsam und fällt gern aus, darum nach einer Pause noch ein Versuch. */
async function ausDerNaehe(ort: Ort, signal: AbortSignal) {
  const suche = () =>
    frage<Bildseite>(
      COMMONS,
      {
        ...BILDANGABEN,
        generator: "geosearch",
        ggscoord: `${ort.lat}|${ort.lon}`,
        ggsradius: WEIT.includes(ort.art) ? "1500" : "200",
        ggsnamespace: "6",
        ggslimit: "40",
      },
      AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    );
  return suche().catch(async (e) => {
    await new Promise((fertig) => setTimeout(fertig, 2000));
    if (signal.aborted) throw e;
    return suche();
  });
}

/**
 * Zuerst das Titelbild und die anderen Bilder aus dem Artikel, dann Aufnahmen aus der Nähe des Orts. `melde` bekommt
 * jedes Mal alle bisherigen, neue kommen immer hinten dazu. Scheitert eine Quelle, genügen die anderen.
 */
export async function ladeFotos(ort: Ort, signal: AbortSignal, melde: (fotos: Foto[]) => void): Promise<void> {
  const fotos: Foto[] = [];
  const dazu = (neue: Foto[]) => {
    if (signal.aborted) return;
    for (const f of neue) if (!fotos.some((g) => g.titel === f.titel)) fotos.push(f);
    if (fotos.length) melde([...fotos]);
  };
  const still = <T>(was: Promise<T[]>) =>
    was.catch((e): T[] => {
      if (!signal.aborted) console.warn("Fotos", e);
      return [];
    });
  const artikel = still(ort.wiki ? ausArtikel(ort.wiki, signal).then(alsFotos) : Promise.resolve([]));
  const naehe = still(ausDerNaehe(ort, signal).then(alsFotos));
  if (ort.bild) {
    const eigenes = await still(frage<Bildseite>(COMMONS, { ...BILDANGABEN, titles: `File:${ort.bild}` }, signal).then(alsFotos));
    // Kennt Maply Urheber und Lizenz gerade nicht, stehen sie auf der Bildseite.
    const angaben = { urheber: "Urheber und Lizenz", lizenz: "auf der Bildseite", seite: commonsSeite(ort.bild) };
    dazu(eigenes.length ? eigenes : [{ quelle: commonsBild(ort.bild, 960), titel: bildname(ort.bild), ...angaben }]);
  }
  const vorn = !ort.bild && ort.wiki ? await titelbild(ort.wiki, signal).catch(() => "") : "";
  dazu((await artikel).sort((a, b) => Number(b.titel === vorn) - Number(a.titel === vorn)));
  dazu(await naehe);
}

/** Verzeichnisse am Ende eines Artikels, auf Deutsch, Französisch, Italienisch und Englisch */
const ANHANG =
  /^(einzelnachweise|weblinks|literatur|siehe auch|quellen|anmerkungen|fussnoten|belege|notes|références|notes et références|voir aussi|liens externes|bibliographie|annexes|articles connexes|note|altri progetti|collegamenti esterni|bibliografia|voci correlate|references|external links|see also|further reading|sources)/i;

export async function ladeText(wiki: string, signal: AbortSignal): Promise<Abschnitt[]> {
  const { basis, titel } = artikelLink(wiki);
  const [seite] = await frage<{ extract?: string }>(
    basis,
    { prop: "extracts", explaintext: "1", exsectionformat: "wiki", redirects: "1", titles: decodeURIComponent(titel) },
    signal,
  );
  // Aus «== Geschichte ==» werden Überschriften. Die Einleitung hat keine.
  const [einleitung, ...teile] = (seite?.extract ?? "").split(/^(={2,6}) *(.+?) *\1$/m);
  const abschnitte: Abschnitt[] = [{ text: einleitung.trim() }];
  let anhang = false;
  for (let i = 0; i < teile.length; i += 3) {
    if (teile[i].length === 2) anhang = ANHANG.test(teile[i + 1]);
    if (!anhang) abschnitte.push({ titel: teile[i + 1], text: teile[i + 2].trim() });
  }
  return abschnitte.filter((a, i, l) => a.text || (a.titel && l[i + 1]?.text));
}

/** Woher das Bild kommt, wenn der Ort kein eigenes hat. Zu einer Bankfiliale zeigt der Artikel den Hauptsitz. */
const bildartikel = (o?: Ort) => (o?.bild || o?.typ === "Staatsbank" ? undefined : o?.wiki);

/** Bilder zu mehreren Orten, nach Kennung. Wikimedia kennt nur feste Breiten wie 330 und 960. */
export function useBilder(orte: Ort[], breite = 330): Record<string, string | undefined> {
  const ausArtikeln = useTitelbilder(orte.flatMap((o) => bildartikel(o) ?? []), breite);
  return Object.fromEntries(orte.map((o) => [o.id, o.bild ? commonsBild(o.bild, breite) : ausArtikeln[bildartikel(o) ?? ""]]));
}

/** Das Bild zu einem Ort, mit der Seite, die Urheber und Lizenz nennt */
export function useOrtsbild(ort?: Ort) {
  const artikel = useArtikel(bildartikel(ort));
  if (ort?.bild) return { quelle: commonsBild(ort.bild), seite: commonsSeite(ort.bild) };
  return artikel !== "fehler" ? artikel?.bild : undefined;
}

/** Titelbilder zu vielen Artikeln, eine Abfrage pro Sprache */
function useTitelbilder(wikis: string[], breite: number) {
  const [bilder, setBilder] = useState<Record<string, string>>({});
  const schluessel = wikis.join("|");
  useEffect(() => {
    const abbruch = new AbortController();
    const signal = AbortSignal.any([abbruch.signal, AbortSignal.timeout(15_000)]);
    const neue = wikis.filter((w) => !bilder[w]);
    const lade = async (sprache: string) => {
      const titel = neue.filter((w) => w.startsWith(`${sprache}:`)).map((w) => w.slice(3));
      const p = { action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1", prop: "pageimages" };
      const antwort = await fetch(
        `https://${sprache}.wikipedia.org/w/api.php?${new URLSearchParams({
          ...p,
          piprop: "thumbnail",
          pithumbsize: String(breite),
          pilimit: "50",
          titles: titel.slice(0, 50).join("|"),
        })}`,
        { signal },
      );
      const { query } = await antwort.json();
      type Umleitung = { from: string; to: string };
      const ziel = (t: string) =>
        [query.normalized, query.redirects].reduce(
          (name: string, liste?: Umleitung[]) => liste?.find((u) => u.from === name)?.to ?? name,
          t,
        );
      const gefunden: Record<string, string> = {};
      for (const t of titel) {
        const quelle = query.pages.find((s: { title: string }) => s.title === ziel(t))?.thumbnail?.source;
        // Logos und Wappen sind Zeichnungen und sehen als Titelbild schlecht aus.
        if (typeof quelle === "string" && /^https:.*\.jpe?g/i.test(quelle)) gefunden[`${sprache}:${t}`] = quelle;
      }
      setBilder((alt) => ({ ...alt, ...gefunden }));
      // Dafür das erste Foto aus dem Artikel, eins nach dem anderen, sonst bremst Wikipedia.
      for (const wiki of titel.map((t) => `${sprache}:${t}`).filter((w) => !gefunden[w])) {
        const [foto] = alsFotos(await ausArtikel(wiki, signal));
        if (foto) setBilder((alt) => ({ ...alt, [wiki]: foto.quelle }));
      }
    };
    for (const sprache of new Set(neue.map((w) => w.slice(0, 2)))) {
      lade(sprache).catch((e) => signal.aborted || console.error("Bilder", e));
    }
    return () => abbruch.abort();
  }, [schluessel]);
  return bilder;
}
