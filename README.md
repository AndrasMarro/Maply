# Maply

Interaktive Wanderkarte für die Schweiz: Wanderungen entdecken, planen, aufnehmen und dabei sehen, was am Weg liegt.

> **Status: Phase 1.** Rund 32 000 Orte sind auf der Karte, filterbar nach Art und Umkreis, viele mit Text zum Lesen. Dazu kommen Ausflugsideen zum Aufdecken und deine besuchten Orte. Richtige Wanderrouten und das Planen folgen. Was wann kommt, steht in den [Umsetzungsphasen](docs/PHASEN.md).

![3D-Modelle für die Spiel-Ebene](blender/vorschau.png)

## Was Maply können soll

- **Entdecken:** Burgen, Aussichtspunkte, Hütten, Denkmäler und Brunnen auf einer Karte, nach Wunsch gefiltert
- **Aufdecken:** jeden Tag drei neue Ideen für die Umgebung, einen Tag oder ein Wochenende
- **Sammeln:** festhalten, wo du schon warst
- **Vorschlagen:** Wanderungen in der Nähe und bekannte Strecken wie der Murtenlauf, mit Schwierigkeit und Dauer
- **Planen:** eigene Routen mit Höhenprofil, Anreise per Bahn und GPX-Export
- **Vorbereiten:** Temperatur, UV, Wind und Wassermenge im Verlauf der Tour
- **Aufnehmen:** Strecke, Steigung und Sehenswürdigkeiten im Rückblick
- **Spielen:** 3D-Karte, die sich aufdeckt, wo du schon warst
- **Extra Geschichte und Militär** (zuschaltbar): Bunker, Sperrstellen, Kriegsdenkmäler und animierte Schlachten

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
| Handy-App (später) | Tauri |

## Lokal starten

Voraussetzungen: [Node.js](https://nodejs.org/) ab 22.12 und [Rust](https://rustup.rs/) mit WebAssembly-Ziel (`rustup target add wasm32-unknown-unknown`). Unter Windows braucht Rust zusätzlich die Microsoft C++ Build Tools.

```powershell
cd web
npm install
npm run dev
```

Danach läuft Maply unter <http://localhost:5173/Maply/>. Nach Änderungen am Rust-Code `npm run wasm` ausführen. Die Orte liegen fertig in `web/public/daten/`, `npm run daten` holt sie frisch aus den offenen Quellen. Die Rust-Tests laufen im Hauptordner mit `cargo test`.

Jede Änderung auf `main` wird geprüft und auf GitHub Pages veröffentlicht. Montags holt GitHub die Orte neu. Fällt eine Quelle aus, bleiben die bisherigen online.

## Aufbau

```text
web/       Oberfläche und Karte
crates/    Rust: core rechnet im Browser, data bereitet die Orte auf
blender/   Bau-Skript für die 3D-Modelle und Vorschaubild
models/    fertige Modelle als .glb
docs/      Umsetzungsphasen und Pläne
```

## 3D-Modelle neu bauen

In Blender im Text-Editor `blender/build_models.py` öffnen und **Run Script** drücken. Das Skript arbeitet in der eigenen Szene «Modell-Test» und schreibt die Dateien nach `models/`. Getestet mit Blender 5.3.

`.blend`-Dateien sind per `.gitignore` ausgeschlossen. Änderungen gehören deshalb ins Skript, sonst liegen sie nur auf dem eigenen Rechner.

## Datenquellen

| Daten | Quelle |
|---|---|
| Karten, Wanderwege, Höhen | [swisstopo / geo.admin.ch](https://www.geo.admin.ch/) |
| Orte und Wege | [OpenStreetMap](https://www.openstreetmap.org/copyright) |
| Texte und Bilder | Wikipedia, Wikidata, Wikimedia Commons |
| Routen | [BRouter](https://brouter.de/), Valhalla als Reserve |
| Fahrplan | [transport.opendata.ch](https://transport.opendata.ch/) |
| Wetter | [Open-Meteo](https://open-meteo.com/) |
| Schlachtorte | [Wikidata](https://www.wikidata.org/) |
| Symbole | [Maki](https://github.com/mapbox/maki) und [Temaki](https://github.com/rapideditor/temaki), gemeinfrei (CC0) |
| Kriegsdenkmäler | [Inventar der Schweizer Armee](https://www.vtg.admin.ch/de/inventario) |

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Karten, Daten, Texte und Bilder aus den Quellen oben haben eigene Bedingungen und müssen in der App genannt werden. Die Ortsdateien unter `daten/` enthalten Daten von OpenStreetMap und stehen unter der [ODbL](https://opendatacommons.org/licenses/odbl/).
