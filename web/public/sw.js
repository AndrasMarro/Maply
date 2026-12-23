// Hält die App und die geladenen Orte auf dem Gerät, damit Maply auch ohne Empfang aufgeht. Dazu kommen die
// Karten, die man für eine Tour gespeichert hat (src/kartenspeicher.ts). Andere Dienste bleiben aussen vor.
const SPEICHER = "maply-1";
/** Länger wartet niemand gern, wenn es schon eine Fassung auf dem Gerät gibt. */
const GEDULD = 4000;
/** Manche Server schicken `Vary: Origin`, dann fände man die eigenen Skripte nicht wieder. */
const EGAL = { ignoreVary: true };
const KARTEN = ["https://wmts.geo.admin.ch", "https://mapsneu.wien.gv.at"];
/** Die Karten werden ohne Ankündigung erneuert. Nach 30 Tagen gilt zuerst wieder das Netz. */
const FRISCH = 30 * 86_400_000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// Beim ersten Besuch lädt die Seite, bevor dieses Programm läuft. Sie meldet nach, was sie schon hat.
self.addEventListener("message", (e) => {
  if (!Array.isArray(e.data)) return;
  const eigene = e.data.filter((adresse) => new URL(adresse).origin === location.origin);
  e.waitUntil(
    caches.open(SPEICHER).then((s) =>
      Promise.all(eigene.map(async (a) => (await s.match(a, EGAL)) || s.add(a).catch(() => {}))),
    ),
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET") return;
  if (KARTEN.includes(origin) && request.cache !== "reload") return e.respondWith(kachel(request));
  // Das Video kommt in Stücken und wäre zu gross für den Speicher.
  if (origin !== location.origin || pathname.includes("/video/")) return;
  e.respondWith(pathname.includes("/assets/") ? vomGeraet(request) : ausDemNetz(e));
});

/** Diese Namen enthalten eine Prüfsumme, gleicher Name heisst gleicher Inhalt. */
async function vomGeraet(request) {
  const speicher = await caches.open(SPEICHER);
  const da = await speicher.match(request, EGAL);
  if (da) return da;
  const antwort = await fetch(request);
  if (antwort.ok) {
    await speicher.put(request, antwort.clone());
    // Ältere Fassungen derselben Datei wegräumen
    const name = (adresse) => adresse.replace(/-[\w-]{8}(\.\w+)$/, "$1");
    for (const alt of await speicher.keys()) {
      if (alt.url !== request.url && name(alt.url) === name(request.url)) await speicher.delete(alt, EGAL);
    }
  }
  return antwort;
}

/** Eine Kachel aus einer der gespeicherten Karten, sonst wie immer aus dem Netz */
async function kachel(request) {
  const da = await caches.match(request.url, EGAL).catch(() => undefined);
  if (!da) return fetch(request);
  if (Date.now() - Number(da.headers.get("X-Gespeichert")) < FRISCH) return da;
  const netz = fetch(request).then((antwort) => (antwort.ok ? antwort : da));
  return Promise.race([netz, new Promise((fertig) => setTimeout(fertig, 1500, da))]).catch(() => da);
}

/** Seite und Orte: das Neuste aus dem Netz, sonst das vom letzten Mal */
async function ausDemNetz(ereignis) {
  const { request } = ereignis;
  const speicher = await caches.open(SPEICHER);
  const alt = await speicher.match(request, { ...EGAL, ignoreSearch: true });
  const netz = fetch(request).then(async (antwort) => {
    // Ohne Zusatz in der Adresse, denn nach der Anmeldung steht dort ein Einmalcode.
    if (antwort.ok) await speicher.put(request.url.split("?")[0], antwort.clone());
    return antwort.ok ? antwort : (alt ?? antwort);
  });
  if (!alt) return netz;
  ereignis.waitUntil(netz.catch(() => {}));
  return Promise.race([netz, new Promise((fertig) => setTimeout(fertig, GEDULD, alt))]).catch(() => alt);
}
