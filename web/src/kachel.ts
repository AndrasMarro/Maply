const KARTEN = ["https://wmts.geo.admin.ch/", "https://mapsneu.wien.gv.at/"];
/** In der App läuft kein Service Worker. MapLibre fragt darum über diese Adresse bei `kachel` nach. */
export const APPKARTEN = "maply-kachel://";
export const ueberDenSpeicher = (url: string) => ({ url: KARTEN.some((k) => url.startsWith(k)) ? url.replace("https://", APPKARTEN) : url });

/** Eine Kachel aus einer der gespeicherten Karten, sonst aus dem Netz. Wie in public/sw.js, nur ohne Erneuern. */
export async function kachel({ url }: { url: string }, halt: AbortController) {
  const adresse = url.replace(APPKARTEN, "https://");
  const antwort = (await caches.match(adresse, { ignoreVary: true })) ?? (await fetch(adresse, { signal: halt.signal }));
  if (!antwort.ok) throw Object.assign(new Error(`Kachel: HTTP ${antwort.status}`), { status: antwort.status });
  return { data: await antwort.arrayBuffer() };
}
