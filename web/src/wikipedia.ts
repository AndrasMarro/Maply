import { useEffect, useState } from "react";

export type Artikel = { text: string; link: string; bild?: { quelle: string; seite: string } };

const nurHttps = (adresse: unknown) =>
  typeof adresse === "string" && adresse.startsWith("https://") ? adresse : undefined;

/** `de:Schloss Thun` */
export const artikelLink = (wiki: string) => {
  const i = wiki.indexOf(":");
  const titel = encodeURIComponent(wiki.slice(i + 1).replaceAll(" ", "_"));
  return { basis: `https://${wiki.slice(0, i)}.wikipedia.org`, titel };
};

async function ladeArtikel(wiki: string, signal: AbortSignal): Promise<Artikel> {
  const { basis, titel } = artikelLink(wiki);
  const antwort = await fetch(`${basis}/api/rest_v1/page/summary/${titel}`, { signal });
  if (!antwort.ok) throw new Error(`Wikipedia: HTTP ${antwort.status}`);
  const a = await antwort.json();
  const quelle = nurHttps(a.thumbnail?.source);
  // Die Bildseite nennt Urheber und Lizenz, die Kurzfassung nicht.
  const datei = nurHttps(a.originalimage?.source)?.split("?")[0].split("/").pop();
  const aufCommons = a.originalimage?.source?.includes("/wikipedia/commons/");
  return {
    text: a.extract ?? "",
    link: `${basis}/wiki/${titel}`,
    bild:
      quelle && datei
        ? { quelle, seite: `${aufCommons ? "https://commons.wikimedia.org" : basis}/wiki/File:${datei}` }
        : undefined,
  };
}

/** `undefined`, solange geladen wird oder es keinen Artikel gibt */
export function useArtikel(wiki?: string) {
  const [artikel, setArtikel] = useState<Artikel | "fehler">();
  useEffect(() => {
    setArtikel(undefined);
    if (!wiki) return;
    const abbruch = new AbortController();
    ladeArtikel(wiki, AbortSignal.any([abbruch.signal, AbortSignal.timeout(10_000)])).then(setArtikel, (e) => {
      if (abbruch.signal.aborted) return;
      console.error("Wikipedia", e);
      setArtikel("fehler");
    });
    return () => abbruch.abort();
  }, [wiki]);
  return artikel;
}
