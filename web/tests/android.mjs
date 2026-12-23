// Nimmt im Emulator eine Tour auf: Bildschirm gesperrt, Oberfläche abgeschossen, App weggewischt. Danach darf
// kein Stück fehlen. Aufruf: node tests/android.mjs <apk>, Bilder landen im Ordner «bilder».
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const APP = "io.github.andrasmarro.maply";
const SPUR = `/data/data/${APP}/files/spur.csv`;
const adb = (...was) => execFileSync("adb", was, { encoding: "utf8", maxBuffer: 1e8 });
const sh = (befehl) => adb("shell", befehl);
const warte = (ms) => new Promise((fertig) => setTimeout(fertig, ms));
const melde = (text) => console.log(new Date().toISOString().slice(11, 19), text);

mkdirSync("bilder", { recursive: true });
const bild = (name) => writeFileSync(`bilder/${name}.png`, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 1e8 }));

async function bis(was, pruefe, sekunden = 60) {
  for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await warte(500)) {
    const wert = await Promise.resolve().then(pruefe).catch(() => undefined);
    if (wert) return wert;
  }
  bild("fehler");
  console.log(sh("logcat -d -t 400"));
  throw new Error(`Nach ${sekunden} s noch nicht: ${was}`);
}

/** Verbindet sich mit der Oberfläche und führt darin JavaScript aus. */
async function oberflaeche() {
  sh(`am start -n ${APP}/.MainActivity`);
  const adresse = await bis("Oberfläche erreichbar", async () => {
    const pid = sh(`pidof ${APP} || true`).trim();
    adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
    const seiten = await (await fetch("http://127.0.0.1:9333/json")).json();
    return seiten.find((s) => s.type === "page")?.webSocketDebuggerUrl;
  });
  const leitung = new WebSocket(adresse);
  await new Promise((ja, nein) => Object.assign(leitung, { onopen: ja, onerror: nein }));
  const offen = new Map();
  leitung.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data);
    offen.get(id)?.(result);
  };
  let nr = 0;
  const js = async (expression) => {
    const antwort = await new Promise((fertig) => {
      offen.set(++nr, fertig);
      leitung.send(JSON.stringify({ id: nr, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    if (antwort.exceptionDetails) throw new Error(antwort.exceptionDetails.exception?.description);
    return antwort.result.value;
  };
  return {
    js,
    zu: () => leitung.close(),
    sieht: (text, sekunden) => bis(`«${text}» sichtbar`, () => js(`document.body.innerText.includes(${JSON.stringify(text)})`), sekunden),
    klicke: (text) =>
      bis(`Knopf «${text}»`, () =>
        js(`(() => { const k = [...document.querySelectorAll("button")].find((b) => b.innerText.trim() === ${JSON.stringify(text)} && !b.disabled); k?.click(); return !!k; })()`),
      ),
  };
}

// 2 m/s nach Norden, ein Punkt pro Sekunde
let schritte = 0;
async function gehe(sekunden) {
  for (const ende = Date.now() + sekunden * 1000; Date.now() < ende; await warte(1000)) {
    adb("emu", "geo", "fix", "8.5900", String(46.64 + (schritte++ * 2) / 111_195), "1440");
  }
}
const laeuftDienst = () => sh(`dumpsys activity services ${APP}`).includes("Aufnahmedienst");
const spur = () => sh(`cat ${SPUR}`).trim().split("\n").map((z) => z.split(",").map(Number));

// Gleich nach dem Start bricht die Verbindung zum Emulator manchmal noch einmal ab.
await bis("Zugriff als root", async () => {
  adb("root");
  await warte(3000);
  adb("wait-for-device");
  return sh("id -u").trim() === "0";
});
adb("install", "-r", process.argv[2]);
for (const recht of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "POST_NOTIFICATIONS"]) sh(`pm grant ${APP} android.permission.${recht}`);
sh("cmd location set-location-enabled true");
await gehe(3);

let app = await oberflaeche();
await app.klicke("Aufnehmen");
bild("1-bereit");
await app.klicke("Aufnahme starten");
await bis("Dienst läuft", laeuftDienst);
await gehe(20);
await app.sieht("GPS auf");
bild("2-laeuft");
app.zu();

melde("Bildschirm sperren, ohne Strom, im Ruhezustand");
sh("dumpsys battery unplug");
sh("input keyevent 223");
await gehe(5);
assert.match(sh("dumpsys power"), /mWakefulness=(Asleep|Dozing)/);
console.log(sh("dumpsys deviceidle force-idle light || true").trim());
await gehe(120);

melde("Oberfläche abschiessen");
const alt = sh(`pidof ${APP}`).trim();
sh(`kill -9 ${alt}`);
await gehe(30);
assert.notEqual(sh(`pidof ${APP} || true`).trim(), alt);
assert.ok(laeuftDienst(), "Der Dienst überlebt den Absturz der Oberfläche");

melde("Entsperren, öffnen, wegwischen");
sh("dumpsys deviceidle unforce");
sh("input keyevent 224");
sh("wm dismiss-keyguard");
app = await oberflaeche();
await app.sieht("Aufnahme 0:0");
app.zu();
const aufgabe = sh("am stack list").match(new RegExp(`taskId=(\\d+): ${APP}/`))?.[1];
assert.ok(aufgabe, "Aufgabe gefunden");
sh(`am stack remove ${aufgabe}`);
await gehe(20);
assert.ok(!sh("am stack list").includes(`${APP}/`), "App ist weggewischt");
assert.ok(laeuftDienst(), "Der Dienst überlebt das Wegwischen");

melde("Wieder öffnen und beenden");
app = await oberflaeche();
await app.js(`document.querySelector(".aufnahmeknopf").click()`).catch(() => {});
await bis("Aufnahmeseite", () => app.js(`(document.querySelector(".aufnahmeknopf")?.click(), document.body.innerText.includes("In Bewegung"))`));
await gehe(5);
await app.sieht("GPS auf");
bild("3-wieder-offen");
assert.match(sh("dumpsys notification --noredact"), /Maply nimmt deine Tour auf/);
const punkte = spur();
await app.klicke("Aufnahme beenden");
await bis("Dienst beendet", () => !laeuftDienst());
bild("4-beendet");

const luecke = Math.max(...punkte.slice(1).map((p, i) => p[0] - punkte[i][0]));
const meter = (punkte.at(-1)[2] - punkte[0][2]) * 111_195;
const angezeigt = await app.js(`document.querySelector("form.speichern").innerText`);
melde(`${punkte.length} Punkte, grösste Lücke ${luecke.toFixed(1)} s, ${meter.toFixed(0)} m, Anzeige: ${angezeigt.split("\n").find((z) => z.includes(" in "))}`);
assert.ok(luecke <= 10, `Lücke von ${luecke} s`);
const erwartet = (schritte - 4) * 2;
assert.ok(Math.abs(meter - erwartet) < erwartet * 0.05, `${meter} m statt ${erwartet} m`);

melde("Speichern, teilen, Zurück-Taste, fremder Link");
await app.klicke("Auswerten und speichern");
await app.sieht("Zurück zur Übersicht", 60);
await bis("Rückblick", () => app.js(`!document.querySelector("form.speichern") && !!document.querySelector(".ortskarte h2")`), 90);
await warte(3000);
bild("5-rueckblick");
assert.equal(sh(`ls ${SPUR} 2>/dev/null || true`).trim(), "", "Nach dem Speichern sind die rohen Punkte weg");
sh("input keyevent 4");
await bis("Zurück-Taste schliesst die Tour", () => app.js(`!document.querySelector(".ortskarte")`));
bild("6-zurueck");
const vorn = () => sh("dumpsys activity activities | grep -m1 -E 'ResumedActivity'");
await app.js(`window.__TAURI_INTERNALS__.invoke("plugin:geraet|teile", { name: "Tour.gpx", art: "application/gpx+xml", inhalt: "<gpx/>" })`);
await bis("Teilen-Menü", () => !vorn().includes(`${APP}/`));
await warte(1500);
bild("7-teilen");
sh("input keyevent 4");
await bis("Maply wieder vorn", () => vorn().includes(`${APP}/`));
const vorher = await app.js("location.href");
await app.js(`(() => { const a = document.createElement("a"); a.href = "https://www.swisstopo.admin.ch/"; a.target = "_blank"; document.body.append(a); a.click(); a.remove(); })()`);
await bis("Link im Browser", () => !vorn().includes(`${APP}/`));
assert.equal(await app.js("location.href"), vorher);
app.zu();
melde("Alles in Ordnung");
