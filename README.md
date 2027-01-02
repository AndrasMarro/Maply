# Maply

Interaktive Wanderkarte für die Schweiz, Liechtenstein und Österreich: Wanderungen entdecken, planen, aufnehmen und dabei sehen, was am Weg liegt.

> **Status: Phase 18.** Maply schlägt 978 Wanderungen in der Schweiz, 46 in Liechtenstein und 1424 in Österreich vor und plant eigene Routen, mit Höhenprofil, Anreise, Wetter im Verlauf der Tour, Wassermenge und Warnungen. Touren lassen sich speichern, mit GPS aufnehmen und als GPX austauschen, und die Karte dazu geht auch ohne Empfang. Auf der 3D-Spiel-Karte lichtet sich der Nebel dort, wo du schon warst. 21 Schlachten und Feldzüge laufen als Film auf einer alten Karte ab, zum Beispiel Morgarten, Laupen, Suworows Zug über die Alpen oder die Befreiung von Wien 1683. In Wien zeigt die Karte U-Bahn, S-Bahn und Strassenbahn. Jeder Kanton und jedes Bundesland stellt sich mit einem eigenen Auftritt und seinen Höhepunkten vor. Dazu kommen Orte mit Text und Fotos, Festungen mit Öffnungstagen, Ausflugsideen nach Wetter und Fahrplan, Rundwanderungen ab Bahnhof und eine Merkliste. Touren lassen sich per Link teilen. Die Android-App nimmt auch bei gesperrtem Bildschirm auf, ihre Entwicklung ruht zurzeit. Das Konto für mehrere Geräte ist gebaut und erscheint, sobald [Supabase eingerichtet](docs/SUPABASE.md) ist. Was wann kommt, steht in den [Umsetzungsphasen](docs/PHASEN.md).

![3D-Modelle der Spiel-Karte](blender/vorschau.png)

## Was Maply können soll

- **Entdecken:** Burgen, Kirchen, Staatsbauten, Lost Places, Seen, Museen, Skigebiete, Wirtschaften und Brunnen auf einer Karte, nach Art, Umkreis, Kanton oder Bundesland gefiltert
- **Auftritt:** jeden Kanton und jedes Bundesland mit Umriss, Kennzahlen und Höhepunkten kennenlernen
- **Aufdecken:** jeden Tag drei neue Ideen für die Umgebung, einen Tag oder ein Wochenende
- **Passend zum Tag:** ein Vorschlag nach Wetter, Tageslicht, Schnee und Zugverbindung ab deinem Ort
- **Sammeln:** festhalten, wo du schon warst
- **Vorschlagen:** Wanderungen in der Nähe und bekannte Strecken wie der Murtenlauf, mit Schwierigkeit, Dauer, Jahreszeit und Anreise
- **Vormerken:** eine Merkliste, sortiert nach der Jahreszeit, in der es passt
- **Planen:** eigene Routen mit Höhenprofil oder eine fertige Runde ab Bahnhof, dazu GPX importieren und exportieren
- **Teilen:** eine Tour als Link verschicken, ohne Konto
- **Vorbereiten:** Temperatur, UV, Wind und Wassermenge im Verlauf der Tour
- **Abgleichen:** mit einem freiwilligen Konto dieselben Touren und Listen auf PC und Handy
- **Aufnehmen:** Strecke, Steigung, Tempo und Sehenswürdigkeiten im Rückblick. Im Browser muss der Bildschirm an bleiben, in der Android-App nicht
- **Spielen:** 3D-Karte, die sich aufdeckt, wo du schon warst, mit gesammelten Orten und Medaillen
- **Wien:** U-Bahn, S-Bahn und Strassenbahn auf der Karte, und zu jeder Station, wofür sich das Aussteigen lohnt
- **Advent:** Christkindlmärkte in beiden Ländern, von Ende Oktober bis Anfang Januar
- **Extra Geschichte und Militär** (zuschaltbar): Bunker, Festungen zum Besichtigen, Kriegsdenkmäler und Schlachten zum Abspielen, mit Text und Quelle zu jedem Schritt

## Technik

| Bereich | Wahl |
|---|---|
| Oberfläche | React, TypeScript, Vite |
| Karte | MapLibre GL JS |
| Rechenkern | Rust als WebAssembly |
| Datenaufbereitung | Rust-Programm in GitHub Actions |
| Login und Abgleich | Supabase |
| Hosting | GitHub Pages |
| 3D-Modelle | Blender, exportiert als GLB |
| Klänge | eigener Synthesizer in Rust, gerechnet im Browser |
| Android-App | Tauri (Rust) mit derselben Oberfläche, GPS-Dienst in Kotlin |

## Lokal starten

Voraussetzungen: [Node.js](https://nodejs.org/) ab 22.12 und [Rust](https://rustup.rs/) mit WebAssembly-Ziel (`rustup target add wasm32-unknown-unknown`). Unter Windows braucht Rust zusätzlich die Microsoft C++ Build Tools.

```powershell
cd web
npm install
npm run dev
```

Danach läuft Maply unter <http://localhost:5173/Maply/>. Nach Änderungen am Rust-Code `npm run wasm` ausführen. Die Orte liegen fertig in `web/public/daten/`, `npm run daten` holt sie frisch aus den offenen Quellen. `npm run wanderungen` erneuert die Wanderrouten, einmal im Jahr genügt. Für Österreich heissen die Befehle `npm run daten:at` und `npm run wanderungen:at`, die Dateien liegen in `web/public/daten/at/`. Für Liechtenstein enden sie auf `:li`. Was in den Quellen fehlt oder falsch ist, steht in `crates/data/hand.json`, die Höhepunkte in `crates/data/tipps*.txt`. Die Rust-Tests laufen im Hauptordner mit `cargo test`, die Tests für Abgleich und Linien in `web/` mit `npm test`.

Jede Änderung auf `main` wird geprüft und auf GitHub Pages veröffentlicht. Montags holt GitHub die Orte neu, die Wanderrouten nicht. Fällt eine Quelle aus, bleiben die bisherigen online.

## Video und Changelog

Unten rechts auf der Karte stehen «So geht’s» und «Neu». Das Video liegt unter `web/public/video/` und hat keinen Ton. Die Android-App hat es nicht dabei und lädt es von der Webseite. Was sich ändert, kommt oben in die Liste in `web/src/aenderungen.ts`. Ein neuer Titel setzt den roten Punkt am Knopf.

## Android-App bauen

Die App ruht seit dem 1. Januar 2027. Die letzte Fassung ist 0.2.0, sie kennt den Stand bis Phase 10.

Voraussetzungen zusätzlich: Java 21, das Android-SDK mit Plattform 37, Build-Tools 37 und NDK 29 sowie `rustup target add aarch64-linux-android`. Die Pfade unten an den eigenen PC anpassen.

```powershell
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
$env:ANDROID_HOME = "F:\Android\sdk"
$env:NDK_HOME = "F:\Android\sdk\ndk\29.0.14206865"
cd web
npm install
npm run app
```

Die fertige Datei liegt danach unter `web/src-tauri/gen/android/app/build/outputs/apk/universal/release/`. Sie läuft ab Android 8 auf Geräten mit 64-Bit-ARM, also auf praktisch allen Handys der letzten Jahre. Aufs Handy kopieren, antippen und das Installieren aus dieser Quelle erlauben.

Android nimmt eine neue Fassung nur an, wenn sie mit demselben Schlüssel unterschrieben ist. Gradle legt ihn beim ersten Bau unter `.android/debug.keystore` im Benutzerordner an. Diese Datei sichern und nicht ins Repo legen. Geht sie verloren, muss man die App vor dem nächsten Update löschen, und mit ihr die Touren darin.

Ändert sich etwas an App oder Aufnahme, nimmt GitHub auf jedem Branch ausser `main` im Emulator eine Tour mit gesperrtem Bildschirm auf und prüft sie auf Lücken (`web/tests/android.mjs`).

Ändert sich etwas an der Webseite, klickt GitHub sie in Safari, auf dem iPhone im Simulator, in Brave, Edge, Chrome und Firefox durch (`web/tests/browser.mjs`). Von Hand geht es mit `node tests/browser.mjs chrome` im Ordner `web`, nach `npm run build` und mit dem passenden WebDriver.

## Aufbau

```text
web/       Oberfläche und Karte, in src-tauri/ die Android-App
crates/    Rust: core rechnet im Browser, data bereitet Orte und Wanderungen auf
blender/   Bau-Skript für die 3D-Modelle und Vorschaubild
models/    fertige Modelle als .glb
supabase/  Tabelle und Zugriffsregeln für das Konto, mit Test
docs/      Umsetzungsphasen und Pläne
```

## 3D-Modelle neu bauen

In Blender im Text-Editor `blender/build_models.py` öffnen und **Run Script** drücken. Das Skript arbeitet in der eigenen Szene «Modell-Test» und schreibt die Dateien nach `models/`. Getestet mit Blender 5.3.

`.blend`-Dateien sind per `.gitignore` ausgeschlossen. Änderungen gehören deshalb ins Skript, sonst liegen sie nur auf dem eigenen Rechner.

## Datenquellen

| Daten | Quelle |
|---|---|
| Karten, Luftbilder, Wanderwege, Wegkategorien, Höhen, Grenzen, auch für Liechtenstein | [swisstopo / geo.admin.ch](https://www.geo.admin.ch/) |
| Karten von Österreich | [basemap.at](https://basemap.at/) (CC BY 4.0) |
| Wegmarkierungen und Pisten in Österreich | [Waymarked Trails](https://hiking.waymarkedtrails.org/), aus OpenStreetMap |
| Gelände der Spiel-Karte, Höhen ausserhalb der Schweiz | [Mapterhorn](https://mapterhorn.com/attribution), für die Schweiz aus swissALTI3D von swisstopo |
| Boden der Spiel-Karte in Österreich | [OpenFreeMap](https://openfreemap.org/), aus OpenStreetMap |
| Wanderrouten und Sperrungen in der Schweiz | Bundesamt für Strassen ASTRA, [SchweizMobil](https://schweizmobil.ch/) |
| Wanderrouten und Grenzen in Österreich und Liechtenstein | [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Ortssuche in Österreich | [Photon](https://photon.komoot.io/), aus OpenStreetMap |
| Murtenlauf | [Murtenlauf](https://www.morat-fribourg.ch/), Linie aus OpenStreetMap |
| Orte und Wege | [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Texte und Bilder | Wikipedia, Wikidata, Wikimedia Commons |
| Wegsuche | [OSRM](https://routing.openstreetmap.de/), als Reserve [Valhalla](https://valhalla.openstreetmap.de/), betrieben vom FOSSGIS e.V. |
| Schiessanzeigen | Schweizer Armee, über geo.admin.ch |
| Haltestellen, Wildruhezonen, historische Wege | BAV, BAFU und ASTRA, über geo.admin.ch |
| Fahrplan | [transport.opendata.ch](https://transport.opendata.ch/), in Österreich [Transitous](https://transitous.org/sources/) |
| Wetter | [Open-Meteo](https://open-meteo.com/) (CC BY 4.0, kostenlos nur für nicht-kommerzielle Nutzung) |
| Schlachtorte | [Wikidata](https://www.wikidata.org/) |
| Verläufe der Schlachten | von Hand aus Wikipedia, dem Historischen Lexikon der Schweiz und weiteren Quellen, die bei jedem Schritt stehen |
| U-Bahn, S-Bahn, Strassenbahn, Denkmäler und Gedenktafeln in Wien | [Stadt Wien – data.wien.gv.at](https://data.wien.gv.at/) (CC BY 4.0) |
| Fahnen und Hymnen | [Wikimedia Commons](https://commons.wikimedia.org/), Urheber und Lizenz stehen bei der Hymne |
| Alte Karten in Österreich | [Land Steiermark](https://data.steiermark.at/) und [Stadt Wien](https://data.wien.gv.at/) (CC BY 4.0), Meyers Zeitungsatlas über [Wikimaps Warper](https://warper.wmflabs.org/maps/8062) (gemeinfrei) |
| Christkindlmärkte | von Hand aus [austria.info](https://www.austria.info/de-at/inspiration/advent-und-weihnachtsmaerkte/), [wien.info](https://www.wien.info/de/weihnachtsmarkt), [nume.ch](https://www.nume.ch/weihnachtsmaerkte-2026-schweiz/) und [Swiss Activities](https://www.swissactivities.com/en-ch/christmas-markets/), Lage aus OpenStreetMap |
| Symbole | [Maki](https://github.com/mapbox/maki) und [Temaki](https://github.com/rapideditor/temaki), gemeinfrei (CC0) |
| Bunker, Festungen und Sperren mit Baugeschichte | [armasuisse, Inventar der Kampf- und Führungsbauten](https://www.ar.admin.ch/de/adab-hobim-de), Stand Mai 2023, dazu OpenStreetMap |
| Öffnungstage der Festungen | von Hand bei den Betreibern gesammelt, Stand in `web/src/festungen.json` |
| Kriegsdenkmäler | [Inventar der Schweizer Armee](https://www.vtg.admin.ch/de/inventario) |

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Karten, Daten, Texte und Bilder aus den Quellen oben haben eigene Bedingungen und müssen in der App genannt werden. Die Ortsdateien unter `daten/` enthalten Daten von OpenStreetMap und stehen unter der [ODbL](https://opendatacommons.org/licenses/odbl/).
