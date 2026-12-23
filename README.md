# Maply

Interaktive Wanderkarte für die Schweiz: Wanderungen entdecken, planen, aufnehmen und dabei sehen, was am Weg liegt.

> **Status: Planung.** Es gibt noch keine lauffähige App, nur erste 3D-Modelle. Was wann kommt, steht in den [Umsetzungsphasen](docs/PHASEN.md).

![3D-Modelle für die Spiel-Ebene](blender/vorschau.png)

## Was Maply können soll

- **Entdecken:** Burgen, Aussichtspunkte, Hütten, Denkmäler und Brunnen auf einer Karte, nach Wunsch gefiltert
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

## Aufbau

```text
blender/   Bau-Skript für die 3D-Modelle und Vorschaubild
models/    fertige Modelle als .glb
docs/      Umsetzungsphasen und Pläne
```

`web/` (Oberfläche) und `crates/` (Rust) kommen in Phase 0 dazu.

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
| Kriegsdenkmäler | [Inventar der Schweizer Armee](https://www.vtg.admin.ch/de/inventario) |

## Lizenz

Der Code steht unter der [MIT-Lizenz](LICENSE). Karten, Daten, Texte und Bilder aus den Quellen oben haben eigene Bedingungen und müssen in der App genannt werden.
