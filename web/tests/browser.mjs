// Klickt Maply in einem echten Browser durch: Start, Suche, Auftritt, Schlacht als Film, Denkmal, Spiel-Karte, Wanderung,
// Verlust der Grafik, Speicher, Video und offline. Braucht `dist` und den WebDriver des Browsers. Aufruf: node tests/browser.mjs <browser> [Adresse]
// Bilder und Ergebnis landen im Ordner «bilder/<browser>».
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";

const [name = "chrome", fremd] = process.argv.slice(2);
const ordner = join("bilder", name);
mkdirSync(ordner, { recursive: true });
const warte = (ms) => new Promise((fertig) => setTimeout(fertig, ms));
const treiber = (umgebung, datei) => (process.env[umgebung] ? join(process.env[umgebung], datei) : datei);
const chromium = (mehr = {}) => ({ args: ["--headless=new", "--window-size=1280,800", "--mute-audio"], ...mehr });

const BROWSER = {
  chrome: { befehl: [treiber("CHROMEWEBDRIVER", "chromedriver"), "--port=9515"], will: { browserName: "chrome", "goog:chromeOptions": chromium() } },
  edge: { befehl: [treiber("EDGEWEBDRIVER", "msedgedriver"), "--port=9515"], will: { browserName: "MicrosoftEdge", "ms:edgeOptions": chromium() } },
  // Brave ist ein Chromium. Seine Fassung hinkt dem Treiber von Chrome manchmal etwas nach.
  brave: {
    befehl: [treiber("CHROMEWEBDRIVER", "chromedriver"), "--port=9515", "--disable-build-check"],
    will: { browserName: "chrome", "goog:chromeOptions": chromium({ binary: process.env.BRAVE }) },
  },
  firefox: {
    befehl: [treiber("GECKOWEBDRIVER", "geckodriver"), "--port=9515"],
    // Ohne Grafikkarte schaltet Firefox WebGL2 sonst ab.
    will: { browserName: "firefox", "moz:firefoxOptions": { args: ["-headless", "--width=1280", "--height=800"], prefs: { "webgl.force-enabled": true } } },
  },
  safari: { befehl: ["safaridriver", "--port=9515"], will: { browserName: "safari" } },
  iphone: { befehl: ["safaridriver", "--port=9515"], will: { browserName: "safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": process.env.IPHONE } },
};
const { befehl, will } = BROWSER[name];
const handy = name === "iphone";

/** Läuft vor Maply: merkt sich Fehler und Tonspuren und legt fest, was auf dem Gerät gespeichert ist. */
const HORCHER = `<script>(() => {
  const f = (window.__fehler = []), merke = (x) => f.push(String(x).slice(0, 300));
  addEventListener("error", (e) => {
    const wo = e.target?.src || e.target?.href;
    if (e.message) merke(e.message + " " + (e.filename || "") + ":" + e.lineno);
    else if (wo && new URL(wo, location).origin === location.origin) merke("lädt nicht: " + wo);
  }, true);
  addEventListener("unhandledrejection", (e) => merke("Versprechen: " + (e.reason?.stack || e.reason)));
  const alt = console.error;
  console.error = (...a) => { merke(a.map((x) => x?.stack || x).join(" ")); alt(...a); };
  const A = window.AudioContext; window.__ton = [];
  if (A) window.AudioContext = class extends A { constructor(...a) { super(...a); __ton.push(this); } };
  for (const [k, v] of new URLSearchParams(location.search)) localStorage.setItem(k, v);
})()</script>`;
const ARTEN = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".glb": "model/gltf-binary", ".webmanifest": "application/manifest+json" };
const server = createServer((frage, antwort) => {
  const pfad = decodeURIComponent(new URL(frage.url, "http://x").pathname).replace(/^\/Maply\//, "") || "index.html";
  const datei = join("dist", pfad);
  if (pfad.includes("..") || !existsSync(datei)) return antwort.writeHead(404).end();
  let inhalt = readFileSync(datei);
  if (pfad === "index.html") inhalt = Buffer.from(inhalt.toString().replace("<head>", `<head>${HORCHER}`));
  const kopf = { "Content-Type": ARTEN[extname(pfad)] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
  // Safari spielt Videos nur, wenn der Server Stücke liefert.
  const stueck = /bytes=(\d+)-(\d*)/.exec(frage.headers.range ?? "");
  if (!stueck) return antwort.writeHead(200, kopf).end(inhalt);
  const [von, bis] = [Number(stueck[1]), stueck[2] ? Number(stueck[2]) : inhalt.length - 1];
  antwort.writeHead(206, { ...kopf, "Content-Range": `bytes ${von}-${bis}/${inhalt.length}` }).end(inhalt.subarray(von, bis + 1));
});
if (!fremd) await new Promise((fertig) => server.listen(4180, "127.0.0.1", fertig));
const ADRESSE = fremd ?? "http://127.0.0.1:4180/Maply/";

const fahrer = spawn(befehl[0], befehl.slice(1), { stdio: ["ignore", "inherit", "inherit"] });
fahrer.on("error", (e) => { console.error(e); process.exit(1); });
fahrer.on("exit", (code, signal) => console.log("Treiber beendet:", code ?? signal));
let sitzung = "";
async function ruf(weg, was, art = was === undefined ? "GET" : "POST", geduld = 60_000) {
  const antwort = await fetch(`http://127.0.0.1:9515${sitzung}${weg}`, {
    method: art, body: was && JSON.stringify(was), headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(geduld),
  });
  const { value } = await antwort.json();
  if (value?.error) throw new Error(`${value.error}: ${value.message?.slice(0, 300)}`);
  return value;
}
const js = (code, ...args) => ruf("/execute/sync", { script: code, args });
async function bis(was, code, sekunden = 20, ...args) {
  for (const ende = Date.now() + sekunden * 1000; ; await warte(250)) {
    const wert = await js(code, ...args).catch((e) => (Date.now() > ende ? Promise.reject(e) : undefined));
    if (wert) return wert;
    if (Date.now() > ende) throw new Error(`nach ${sekunden} s noch nicht: ${was}`);
  }
}
/** Ein echter Klick, wie von Hand: nur er darf Ton und Vollbild einschalten. */
async function klick(css, text = "", sekunden = 20) {
  const element = await bis(`${css} «${text}»`, `return [...document.querySelectorAll(arguments[0])].find((e) => {
    const r = e.getBoundingClientRect(); return r.width && r.height && !e.disabled && (e.innerText + " " + (e.ariaLabel ?? "")).includes(arguments[1]); })`, sekunden, css, text);
  await js(`arguments[0].scrollIntoView({ block: "center" })`, element);
  await warte(350);
  await ruf(`/element/${Object.values(element)[0]}/click`, {});
}
const bild = async (wie) => writeFileSync(join(ordner, `${wie}.png`), Buffer.from(await ruf("/screenshot"), "base64"));
async function oeffne(gespeichert = {}) {
  const frage = new URLSearchParams({ "maply.land": "ch", "maply-ton": "0.5", ...gespeichert });
  await ruf("/url", { url: `${ADRESSE}?${frage}` }).catch((e) => console.log("  lädt noch:", e.message.slice(0, 80)));
  await bis("Karte bereit", `return document.querySelector(".kartenknoepfe button:not([disabled])")`, 60);
}
const gemalt = `const f = document.querySelector(arguments[0]); if (!f?.width) return 0;
  const k = document.createElement("canvas"); k.width = k.height = 64; const s = k.getContext("2d"); s.drawImage(f, 0, 0, 64, 64);
  return s.getImageData(0, 0, 64, 64).data.filter((x, i) => i % 4 === 3 && x > 20).length`;

const PRUEFUNGEN = {
  async start() {
    const beginn = Date.now();
    await oeffne();
    const [breit, inhalt, gl] = await js(`const g = document.createElement("canvas").getContext("webgl2");
      return [innerWidth, document.documentElement.scrollWidth, g && g.getParameter(g.VERSION)]`);
    if (inhalt > breit + 1) throw new Error(`Seite ist ${inhalt} breit, das Fenster ${breit}`);
    if (!gl) throw new Error("kein WebGL2");
    await warte(5000);
    return `${((Date.now() - beginn - 5000) / 1000).toFixed(1)} s, ${breit} breit, ${gl}`;
  },
  async suche() {
    await oeffne();
    const feld = await bis("Suchfeld", `return document.querySelector(".suche input")`);
    await ruf(`/element/${Object.values(feld)[0]}/value`, { text: "Russisches Denkmal" });
    await klick(".suche li button");
    return bis("Ortskarte", `return document.querySelector(".ortskarte h2")?.innerText`);
  },
  async auftritt() {
    await oeffne();
    await klick(".gebiet button");
    await klick(".figuren button", "Freiburg");
    await bis("Auftritt", `return document.querySelector(".auftritt[open]")`);
    await warte(3000);
    const [rechts, breit, ton] = await js(`const r = document.createRange(); r.selectNodeContents(document.querySelector(".auftritt[open] h2"));
      return [Math.round(r.getBoundingClientRect().right), innerWidth, __ton.map((t) => t.state).join()]`);
    if (rechts > breit) throw new Error(`Titel reicht bis ${rechts} von ${breit}`);
    // Auf Rechnern ohne Lautsprecher startet Firefox den Ton nie.
    const stumm = name === "firefox" && ton === "suspended";
    if (ton !== "running" && !stumm) throw new Error(`Ton: «${ton}»`);
    await bild("auftritt-offen");
    await klick(".auftritt .los");
    return `Titel bis ${rechts} von ${breit}, ${stumm ? "Ton hier nicht prüfbar" : "Ton läuft"}`;
  },
  async schlacht() {
    await oeffne();
    await klick("button", "Geschichte");
    await klick("button", "Schlacht bei Murten");
    await bis("Duell", `return document.querySelector(".duell[open]")`);
    await warte(2500);
    const figuren = await js(gemalt, ".duell .figurbild");
    await bild("schlacht-duell");
    await klick(".duell button", "Als Film ansehen");
    await bis("Film", `return document.querySelector(".kino")`);
    await warte(9000);
    const feld = await js(gemalt, ".schlachtfeld");
    const voll = await js(`return Boolean(document.fullscreenElement)`);
    await bild("schlacht-film");
    if (!figuren || !feld) throw new Error(`Figuren ${figuren}, Schlachtfeld ${feld}`);
    await klick(".kino button", "Nächster Schritt");
    await klick(".kino button", "Film schliessen");
    await bis("Film zu", `return !document.querySelector(".kino")`);
    return `Figuren ${figuren}, Feld ${feld}, Vollbild ${voll ? "ja" : "nein"}`;
  },
  async denkmal() {
    await oeffne();
    const feld = await bis("Suchfeld", `return document.querySelector(".suche input")`);
    await ruf(`/element/${Object.values(feld)[0]}/value`, { text: "Schlacht von Laupen" });
    await klick(".suche li button", "Denkmal");
    await klick(".zur-schlacht");
    return bis("Duell", `return document.querySelector(".duell[open] h2")?.innerText`);
  },
  async spiel() {
    await oeffne();
    await klick(".kartenknoepfe button", "Spiel-Karte");
    await warte(9000);
    return js(`return document.querySelector(".kartenknoepfe button[aria-pressed='true']")?.innerText`);
  },
  async wanderung() {
    await oeffne();
    await klick(".reiter button", "Wandern");
    await klick(".inhalt li button");
    await bis("Titel der Wanderung", `return document.querySelector(".inhalt article h2")`);
    await warte(3000);
    return js(`return document.querySelector(".inhalt article h2").innerText`);
  },
  /** Handys nehmen der Karte im Hintergrund die Grafik weg. Sie muss neu entstehen, und die Seite darf nicht weiss werden. */
  async grafik() {
    await oeffne();
    await js(`const k = document.querySelector(".maplibregl-canvas"); k.dataset.alt = 1; k.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`);
    await klick(".reiter button", "Wandern");
    await bis("Liste der Wanderungen", `return document.querySelector(".inhalt li button")`);
    await bis("neue Karte", `return document.querySelector(".maplibregl-canvas:not([data-alt])") && document.querySelector(".kartenknoepfe button:not([disabled])")`);
    return "Karte baut sich neu auf";
  },
  async speicher() {
    await oeffne();
    const feld = await bis("Suchfeld", `return document.querySelector(".suche input")`);
    await ruf(`/element/${Object.values(feld)[0]}/value`, { text: "Russisches Denkmal" });
    await klick(".suche li button");
    await klick("button.besuch");
    await oeffne();
    await klick(".reiter button", "Gespeichert");
    await bis("Besuch nach dem Neuladen", `return document.querySelector(".inhalt").innerText.match(/1 (Ort|besucht)|Besucht|Denkmal/)`);
    return "Besuch bleibt gespeichert";
  },
  async video() {
    await oeffne();
    await klick("button", "So geht’s");
    await bis("Video", `const v = document.querySelector("dialog[open] video"); if (!v) return; if (v.preload !== "auto") { v.preload = "auto"; v.load(); } return v.readyState >= 1 && v.duration > 10`, 30);
    return "Video lädt";
  },
  async offline() {
    await oeffne();
    await bis("Dienst im Hintergrund", `return navigator.serviceWorker?.controller`, 30);
    return "bereit für offline";
  },
};

/** Probe auf einer Seite ohne Maply: Manche Macs von GitHub zeichnen gar nichts, nicht einmal Text. Gibt den Grund zurück. */
async function zeichnetNicht() {
  await ruf("/url", { url: `${ADRESSE}leer` });
  return js(`try { return [document.createElement("canvas"), new OffscreenCanvas(8, 8)].map((k) => {
    k.width = k.height = 8; const s = k.getContext("2d"); s.fillRect(0, 0, 8, 8); const [, , , a] = s.getImageData(1, 1, 1, 1).data;
    return a > 200 ? "" : "Deckkraft " + a; }).join(""); } catch (e) { return String(e); }`);
}

/** Gegenprobe ohne Maply: Stürzt der Browser schon hier ab, liegt es am Rechner. */
async function probeWebgl() {
  const text = await js(`try { const k = document.createElement("canvas"); k.width = k.height = 512; document.body.append(k);
    const g = k.getContext("webgl2"); if (!g) return "fehlt"; let n = 0;
    const male = () => { g.clearColor(1, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); if (++n < 120) requestAnimationFrame(male); }; male();
    const p = new Uint8Array(4); g.readPixels(1, 1, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); return p.join() + " " + g.getParameter(g.VERSION); } catch (e) { return String(e); }`);
  await warte(4000);
  await js("return 1");
  return text;
}

const ergebnis = {};
/** Öffnet den Browser und gibt erst auf, wenn er auch beim dritten Mal nicht zeichnet. */
async function starte() {
  if (sitzung) await ruf("", undefined, "DELETE").catch(() => {});
  sitzung = "";
  // Safari und der iPhone-Simulator brauchen manchmal mehrere Anläufe.
  const oeffneSitzung = (mal) => ruf("/session", { capabilities: { alwaysMatch: { ...will, timeouts: { pageLoad: 45_000 } } } }, "POST", 300_000)
    .catch((e) => { if (mal === 1) throw e; console.log("noch einmal:", e.message.slice(0, 120)); return warte(5000).then(() => oeffneSitzung(mal - 1)); });
  for (let mal = 1; ; mal++) {
    const { sessionId, capabilities } = await oeffneSitzung(name === "safari" || handy ? 5 : 1);
    sitzung = `/session/${sessionId}`;
    console.log(capabilities.browserName, capabilities.browserVersion, capabilities.platformName);
    const grund = await zeichnetNicht();
    if (!grund) break;
    console.log("Der Browser zeichnet nicht einmal auf einer leeren Seite, das liegt am Rechner und nicht an Maply:", grund);
    if (mal === 3) throw new Error("Dieser Rechner kann nicht zeichnen");
    await ruf("", undefined, "DELETE");
    sitzung = "";
    await warte(5000);
  }
  console.log("WebGL2 ohne Maply:", await probeWebgl());
  if (name === "safari") await ruf("/window/rect", { width: 1280, height: 860 });
}
let verloren = 0;
/** Geht das Fenster verloren, ist der Browser abgestürzt. Dann einmal von vorn, sonst reisst ein Absturz alle übrigen Prüfungen mit. */
async function versuche(was, pruefe) {
  const beginn = Date.now();
  try { return await pruefe(); } catch (e) {
    if (!/invalid session id|no such window/.test(e.message) || ++verloren > 3) throw e;
    console.log(`  Fenster verloren bei «${was}» nach ${Math.round((Date.now() - beginn) / 1000)} s, neuer Anlauf`);
    await warte(5000);
    await starte();
    return `zweiter Anlauf: ${await pruefe()}`;
  }
}
try {
  for (let i = 0; ; i++) {
    // Auf den Macs von GitHub braucht der Treiber manchmal über eine halbe Minute.
    try { await ruf("/status"); break; } catch (e) { if (i > 120) throw e; await warte(1000); }
  }
  await starte();
  for (const [was, pruefe] of Object.entries(PRUEFUNGEN)) {
    let gut = true, text;
    try { text = await versuche(was, pruefe); } catch (e) { [gut, text] = [false, e.message]; }
    const fehler = [...new Set(await js(`return window.__fehler ?? []`).catch((e) => [e.message]))];
    await bild(was).catch((e) => console.log("  kein Bild:", e.message));
    // Fremde Dienste dürfen ausfallen, das fängt Maply ab. Hier zählt der eigene Code.
    ergebnis[was] = { gut, text, fehler };
    console.log(gut ? "gut   " : "FEHLER", was.padEnd(10), text, fehler.length ? `\n         ${fehler.join("\n         ")}` : "");
  }
} finally {
  if (sitzung) await ruf("", undefined, "DELETE").catch(() => {});
  fahrer.kill();
  server.close();
  writeFileSync(join(ordner, "ergebnis.json"), JSON.stringify(ergebnis, null, 1));
}
const zahl = Object.values(ergebnis).filter((e) => e.gut).length;
console.log(`${name}: ${zahl} von ${Object.keys(PRUEFUNGEN).length} gut`);
process.exit(zahl === Object.keys(PRUEFUNGEN).length ? 0 : 1);
