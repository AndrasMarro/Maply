# Phase 1: Karte und Orte – Detailplan

**Ziel:** Du findest ohne Ortskenntnis, was es in einer Gegend zu sehen gibt.

**Aufbau:** `crates/data` holt einmal pro Woche Orte aus OpenStreetMap, Wikidata und dem Geoportal des Bundes und schreibt drei JSON-Dateien nach `web/public/daten/` (nicht im Repo). Die Web-App lädt sie bei Bedarf, filtert sie und zeigt sie gebündelt auf der Karte. Texte aus Wikipedia kommen erst beim Öffnen eines Ortes.

**Vorgabe:** [PHASEN.md, Phase 1](../../PHASEN.md#phase-1-karte-und-orte)

## Feste Entscheidungen

| Datei | Arten | Geladen |
|---|---|---|
| `orte.json` | `burg`, `ruine`, `denkmal`, `aussicht`, `huette`, `museum` | immer |
| `wasser.json` | `wasser` | wenn eingeschaltet |
| `militaer.json` | `bunker`, `sperre`, `kriegsdenkmal`, `schlacht` | wenn eingeschaltet |

- **Erster Besuch:** alle Arten aus `orte.json` an, Wasser und Militär aus.
- **Namenlose Ruinen** ohne Text fallen weg. In OpenStreetMap sind das meist zerfallene Ställe.
- **Kriegsdenkmäler:** Inventar der Armee mit Link auf das Objektblatt. Ein gleiches Denkmal aus OpenStreetMap im Umkreis von 50 m zeigen wir nicht doppelt.
- **Schlachten:** Wikidata, Zuordnung über Land oder Ort. Angezeigt wird nur das Jahr, weil die Tage vor 1582 in Wikidata teils julianisch, teils gregorianisch sind.
- **Bunker:** `access=yes` oder Museum = «öffentlich», `access=no/private` = «nur von aussen», `access=permit` = «mit Bewilligung», sonst «unbekannt».
- **Fremde Daten:** Links nur mit `http(s)`, Texte nie als HTML.
- **Fehlt eine Quelle oder ist die Anzahl auffällig klein,** bricht das Programm ab und schreibt nichts. Die letzte Version bleibt online.
- **Entfernungen** rechnet `crates/core`.
- **Kartentexte** zeichnet MapLibre mit den Schriften des Geräts, ohne Schrift-Server.
- **Symbole:** Maki und Temaki (beide CC0).

## Aufgaben

### 1. Daten (`crates/data`)

- [x] `osm.rs`: `ort(element) -> Option<Ort>` mit Tests für Art, Bezeichnung, Zugang, Links und das Weglassen namenloser Ruinen
- [x] `quellen.rs`: Abfragen mit Wiederholung; `wikidata.rs`: Artikel und Schlachten, Test für Jahreszahlen vor Christus
- [x] `main.rs`: Mindestmengen prüfen, dann alle Dateien schreiben
- [x] `npm run daten`

### 2. Kern (`crates/core`)

- [x] `distances(lonlat, lon, lat) -> Vec<f64>` in Metern, Test mit bekannter Strecke Bern–Zürich

### 3. Web-App

- [x] Ebenen: Landeskarte, Luftbild, Dufourkarte, Siegfriedkarte, dazu Wanderwege
- [x] Orte mit Symbolen, gebündelt; Klick auf ein Bündel zoomt hinein
- [x] Filter nach Art, «Nur mit Text» und Umkreis; Auswahl bleibt auf dem Gerät gespeichert
- [x] Liste nach Entfernung, bedienbar ohne Karte
- [x] Ortskarte mit Inschrift, Wikipedia-Text, Bild, Quelle und Zugang
- [x] Suche in den eigenen Orten und bei swisstopo

### 4. Veröffentlichen

- [ ] Wöchentlicher Lauf. Die Orte liegen im Repo, nur der Wochenlauf holt frische (geändert, nachdem OpenStreetMap den ersten Lauf auf GitHub mit 502 abbrach)

## Darauf achten

1. Daten nicht erreichbar: Karte und Suche laufen weiter, eine Meldung erklärt es.
2. Wikipedia nicht erreichbar oder Artikel fehlt: Ort bleibt nutzbar, Link statt Text.
3. Gespeicherte Auswahl kaputt oder veraltet: Startwerte statt leerer Seite.
4. Standort abgelehnt: Meldung mit Ausweg (Kartenmitte oder Suche).
5. 30 000 Orte: Filtern darf am Handy nicht spürbar hängen.

## Nicht in Phase 1

- **Sperrstellen als eigene Ebene:** Die Liste auf Wikipedia hat keine Koordinaten. Ihre Bunker und Panzersperren sind einzeln auf der Karte.
- **Burgen, die nur in Wikidata stehen:** rund 80. Die Abfrage dauert fast eine Minute und bricht leicht ab.
- **Schlachtverläufe:** Phase 7.
