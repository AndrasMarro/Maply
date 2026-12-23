# Phase 0: Fundament – Detailplan

**Ziel:** Unter `https://andrasmarro.github.io/Maply/` läuft eine Karte der Schweiz, Rust rechnet im Browser und jede Änderung auf `main` wird automatisch veröffentlicht.

**Aufbau:** `crates/core` ist der Rechenkern in Rust. `wasm-pack` macht daraus WebAssembly und TypeScript-Typen in `web/src/core/` (nicht im Repo). `web/` zeigt mit React und MapLibre die Karte und ruft den Kern auf.

**Vorgabe:** [PHASEN.md, Phase 0](../../PHASEN.md#phase-0-fundament)

## Feste Entscheidungen

- Basis-Pfad `/Maply/` (Gross-/Kleinschreibung zählt bei GitHub Pages)
- Landeskarte: swisstopo-Kacheln `ch.swisstopo.pixelkarte-farbe`, bis Zoom 19, ohne Schlüssel
- Wanderzeit: Formel aus dem Geoportal des Bundes ([ProfileService.js](https://github.com/geoadmin/mf-geoadmin3/blob/master/src/components/profile/ProfileService.js)). Sie braucht das Höhenprofil, nicht nur Strecke und Aufstieg.
- Beispieltour Göschenen–Suworow-Denkmal–Andermatt als feste Datei. Phase 2 ersetzt sie durch echte Vorschläge.
- Kein Service Worker in Phase 0. Offline kommt mit den gespeicherten Touren in Phase 3.

## Aufgaben

### 1. Rechenkern

`crates/core/src/lib.rs`: `tour_stats(dist_m: &[f64], height_m: &[f64]) -> Result<TourStats, JsError>` mit `TourStats { distance_m, ascent_m, descent_m, minutes }`

- [x] Tests zuerst: 5 km flach = 71 min; 3 km mit 10 % Steigung = 60 min; 1 km mit +50 % = 85 min und −50 % = 45 min; Formel bei ±40 % ohne Sprung; Aufstieg und Abstieg getrennt
- [x] Ungültige Eingaben geben einen Fehler: ungleiche Länge, weniger als zwei Punkte, NaN, rückwärts laufende Distanz
- [x] `cargo test`, `cargo clippy -- -D warnings` und `cargo fmt --check` sind sauber

### 2. Web-App

- [x] `web/` mit Vite, React, TypeScript, MapLibre
- [x] Karte der Schweiz mit Quellenangabe, Zoom, Standort, Massstab, deutsche Beschriftung
- [x] Beispieltour als Linie, dazu Strecke, Auf- und Abstieg und Wanderzeit aus Rust
- [x] Fällt Rust oder WebGL aus, erscheint eine verständliche Meldung statt einer leeren Seite

### 3. Installierbar

- [x] Icon als SVG im Stil des Wegweisers (in klein besser lesbar als ein 3D-Bild), `manifest.webmanifest`, Apple-Touch-Icon

### 4. Veröffentlichen

- [ ] `.github/workflows/pages.yml`: Format, Clippy, Tests und Build bei Pull Requests und auf `main`; veröffentlicht wird nur `main`

## Darauf achten

- Handy mit hoher Auflösung: Karte darf nicht unscharf sein
- Schmaler Bildschirm: Tourenkarte darf die Quellenangabe nicht verdecken
- Fehlendes WebGL oder blockiertes WebAssembly
- Pfade unter `/Maply/`: Icons, WASM und Manifest müssen dort laden, nicht unter `/`
- Schweizer Schreibweise: 4,9 km, 1 h 25 min
