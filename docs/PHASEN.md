# Maply: Umsetzungsphasen

Maply ist eine normale Wander-App für die Schweiz. Geschichte und Militär sind ein zuschaltbares Extra, nicht das Thema der App.

| Phase | Ergebnis | Umfang | Stand |
|---|---|---|---|
| [0 Fundament](#phase-0-fundament) | Karte ist online, Rust läuft im Browser | klein | gebaut, Pull Request offen |
| [1 Karte und Orte](#phase-1-karte-und-orte) | Orte finden, filtern und nachlesen | gross | gebaut, noch nicht online |
| [2 Wanderungen](#phase-2-wanderungen-vorschlagen) | Vorschläge, bekannte Strecken, Anreise | mittel | offen |
| [3 Planen](#phase-3-planen-und-vorbereiten) | Eigene Routen, Wetter, Wasser, GPX | gross | offen |
| [4 Konto](#phase-4-konto) | Login, Touren auf allen Geräten | mittel | offen |
| [5 Aufnehmen](#phase-5-aufnehmen) | Tour aufzeichnen und auswerten | gross | offen |
| [6 Spiel-Karte](#phase-6-spiel-karte) | 3D-Karte zum Aufdecken und Sammeln | mittel | offen |
| [7 Geschichte](#phase-7-geschichte-animiert) | Animierte Schlachten und Feldzüge | mittel | offen |
| [8 Handy-App](#phase-8-handy-app) | Aufnahme bei gesperrtem Bildschirm | gross | offen |

**Reihenfolge:** Phase 7 braucht nur Phase 1 und lässt sich vorziehen. Phase 6 braucht für das Aufdecken die Aufnahmen aus Phase 5. Alle anderen bauen aufeinander auf.

## So gehen wir vor

1. Zu Beginn jeder Phase entsteht ein Detailplan mit einzelnen Aufgaben unter `docs/superpowers/plans/`.
2. Jede Phase bekommt einen eigenen Branch und einen Pull Request.
3. Eine Phase ist fertig, wenn alle Punkte unter «Fertig, wenn» auf der veröffentlichten Seite stimmen, auch am Handy.

## Grundsätze für alle Phasen

- **Zuerst lokal:** Touren liegen immer auf dem Gerät. Supabase gleicht nur ab. So geht ohne Empfang nichts verloren.
- **Keine geheimen Schlüssel im Browser:** GitHub Pages liefert alles öffentlich aus.
- **Rust rechnet, TypeScript zeigt an:** GPX, Wanderzeit, Tipps und Spiel-Logik liegen in Rust. Die Oberfläche bleibt TypeScript, weil MapLibre eine JavaScript-Bibliothek ist.
- **Orte vorab aufbereiten:** Orte kommen aus fertigen Dateien im Repo, nicht bei jedem Besuch live von OpenStreetMap.
- **Quellen nennen:** swisstopo, OpenStreetMap und Wikipedia stehen sichtbar auf der Karte oder beim Text.
- **Militär standardmässig aus.**

---

## Phase 0: Fundament

**Ziel:** Die leere App ist online und jede Änderung auf `main` erscheint automatisch.

- [x] `web/` mit React, TypeScript und Vite, Basis-Pfad `/Maply/`
- [x] `crates/core/` in Rust, als WebAssembly eingebunden
- [x] Erste echte Rust-Funktion: Wanderzeit, Auf- und Abstieg aus dem Höhenprofil, mit Tests
- [x] Landeskarte von swisstopo mit MapLibre, Quellenangabe sichtbar
- [ ] GitHub Actions: testen, bauen, veröffentlichen (Prüfung läuft, veröffentlicht wird nach dem Merge)
- [ ] Als Web-App auf dem Handy installierbar (vorbereitet, am Handy zu prüfen)

**Fertig, wenn:** `https://andrasmarro.github.io/Maply/` am PC und am Handy die Landeskarte zeigt und die Rust-Tests in GitHub Actions grün sind.

**Brauche ich von dir:** Repo öffentlich, in den GitHub-Einstellungen unter Pages «GitHub Actions» wählen, Rust samt Microsoft C++ Build Tools installieren.

## Phase 1: Karte und Orte

**Ziel:** Du findest ohne Ortskenntnis, was es in einer Gegend zu sehen gibt.

- [x] Ebenen: Landeskarte, Luftbild, Wanderwege, Dufourkarte, Siegfriedkarte
- [x] `crates/data/`: Rust-Programm, das OpenStreetMap, Wikidata und das Inventar der Armee zu Kartendateien aufbereitet (der wöchentliche Lauf startet nach dem Merge)
- [x] Orte: Burgen und Schlösser, Ruinen, Denkmäler, Aussichtspunkte, Hütten, Museen, Trinkwasser
- [x] Extra «Geschichte und Militär»: Bunker, Panzersperren, Kriegsdenkmäler, Schlachtorte
- [ ] Sperrstellen als eigene Ebene: Es fehlt eine offene Quelle mit Koordinaten. Ihre Bunker und Panzersperren sind einzeln auf der Karte.
- [x] Filter nach Art, Umkreis und «hat einen Text»; deine Auswahl bleibt gespeichert
- [x] Ortskarte mit Wikipedia-Text, Bild und Quelle
- [x] Bunker mit Hinweis «öffentlich», «nur von aussen», «mit Bewilligung» oder «unbekannt»
- [x] Suche nach Orten und Adressen

**Fertig, wenn:** du alle Burgen im Umkreis von 20 km anzeigen kannst, das Suworow-Denkmal mit Text aufgeht und beim ersten Besuch keine Militär-Ebene sichtbar ist.

**Zu klären:** Wiederverwendung der Texte aus dem armasuisse-Inventar. Bis dahin nur Link auf das PDF.

## Phase 2: Wanderungen vorschlagen

**Ziel:** Maply schlägt passende Wanderungen vor und zeigt, wie du hinkommst.

- [ ] Bekannte Strecken: Murtenlauf (17,17 km), Via Suworow, nationale und regionale Wanderland-Routen
- [ ] Vorschläge in der Nähe, nach Standort oder gewähltem Ort
- [ ] Filter: Länge, Aufstieg, Dauer, Schwierigkeit T1 bis T6
- [ ] Tourenseite: Höhenprofil, Wanderzeit, Sehenswürdigkeiten am Weg
- [ ] Anreise und Rückreise mit Bahn und Bus ab deinem Startort
- [ ] Hinweis auf Saison und Wintersperren, wo bekannt

**Fertig, wenn:** die Tour Göschenen–Andermatt über das Suworow-Denkmal Verbindungen ab Bern, Höhenprofil und die Orte am Weg zeigt.

**Zu beachten:** Bekannte Strecken werden fest hinterlegt. Der Routenplaner lieferte für Murten–Freiburg 21 statt 17,17 km.

## Phase 3: Planen und vorbereiten

**Ziel:** Du planst eigene Routen und weisst, was dich unterwegs erwartet.

- [ ] Route per Klick auf die Karte, folgt den Wanderwegen (BRouter, sonst Valhalla)
- [ ] Höhenprofil, Wanderzeit, Leistungskilometer als Zusatzwert
- [ ] Wetter zur Uhrzeit, zu der du dort bist: Temperatur, UV, Wind, Regen
- [ ] Wassermenge nach Dauer und Hitze, dazu Brunnen am Weg. Startwert 0,5 l pro Stunde, in Phase 3 mit Quelle prüfen
- [ ] Warnungen: gesperrte Wanderwege, Schiessanzeigen, Hitze, Dunkelheit bei Ankunft
- [ ] Touren auf dem Gerät speichern, GPX importieren und exportieren

**Fertig, wenn:** eine geplante Tour nach Neuladen ohne Internet noch da ist, ihr GPX sich in der swisstopo-App öffnen lässt und die Wettertipps sich mit der Startzeit ändern.

**Zu beachten:** Open-Meteo ist nur für nicht-kommerzielle Nutzung kostenlos. BRouter war im Test einmal überlastet, deshalb die Reserve.

## Phase 4: Konto

**Ziel:** Deine Touren sind auf PC und Handy gleich.

- [ ] Supabase-Projekt mit Login per E-Mail-Link
- [ ] Tabelle für Touren; jede Zeile ist nur für ihre Besitzerin oder ihren Besitzer lesbar (Row Level Security)
- [ ] Abgleich zwischen Gerät und Konto, auch nach Änderungen ohne Empfang
- [ ] Alle Daten exportieren, Konto samt Daten löschen

**Fertig, wenn:** eine am PC geplante Tour am Handy erscheint und ein Test mit zwei Konten zeigt, dass keines die Touren des anderen lesen kann.

**Brauche ich von dir:** Supabase-Projekt anlegen oder freigeben. Der Gratis-Plan pausiert nach einer Woche ohne Nutzung.

## Phase 5: Aufnehmen

**Ziel:** Du zeichnest eine Tour auf und siehst danach, was du gemacht hast.

- [ ] Aufnahme mit GPS, laufend gesichert, damit ein Absturz nichts löscht
- [ ] Taschenmodus: Bildschirm bleibt an, ist aber schwarz und reagiert nicht auf Berührung
- [ ] GPX-Import von Uhr oder anderer App als gleichwertiger Weg
- [ ] Glättung ungenauer GPS-Punkte in Rust
- [ ] Rückblick: Strecke, Steigung, Tempo, Höhengrafik
- [ ] Rückblick: Sehenswürdigkeiten und historische Ereignisse am Weg
- [ ] Karte einer Tour vorab für unterwegs ohne Empfang speichern

**Fertig, wenn:** eine echte Wanderung von mindestens zwei Stunden ohne Lücke aufgezeichnet ist und der Akkuverbrauch notiert wurde.

**Grenze:** Drückst du die Sperrtaste, stoppt die Aufnahme im Browser. Das löst erst Phase 8.

## Phase 6: Spiel-Karte

**Ziel:** Eine eigene Ebene, die Lust aufs Losgehen macht.

- [ ] 3D-Gelände mit eigenem Kartenstil
- [ ] Modelle aus `models/` auf der Karte: Wegweiser, Berghütte, Burg, Teufelsbrücke, Bunker
- [ ] Nebel, der sich dort lichtet, wo du warst
- [ ] Besuchte Orte sammeln, je Ort ein Steinmännchen
- [ ] Abzeichen, zum Beispiel pro Kanton oder Thema
- [ ] Modelle für Denkmal und Schlachtfeld ergänzen

**Fertig, wenn:** eine Aufnahme den Nebel sichtbar lichtet, die Karte auf deinem Handy flüssig läuft und die normale Karte dadurch nicht langsamer lädt.

**Budget:** höchstens 100 KB pro Modell. Das Bau-Skript bricht sonst ab.

## Phase 7: Geschichte animiert

**Ziel:** Schlachten und Feldzüge laufen auf der Karte ab, mit Text zu jedem Schritt.

- [ ] Datenformat für Verläufe: Einheit, Weg, Zeit, Text, Quelle, Genauigkeit
- [ ] Abspielen, Pause, Zeitleiste, einzelne Schritte
- [ ] Suworow 1799 entlang der Via Suworow
- [ ] Schlacht bei Murten 1476
- [ ] Danach: Zürich 1799, Grauholz und Neuenegg 1798, Napoleon über den Grossen St. Bernhard 1800
- [ ] Verteidigungsanlagen mit Baugeschichte aus dem armasuisse-Inventar, falls die Nutzung geklärt ist
- [ ] Aus jedem Verlauf direkt zur passenden Wanderung

**Fertig, wenn:** Suworows Zug von Airolo bis Ilanz abspielbar ist, jeder Schritt eine Quelle nennt und Unsicheres als ungefähr markiert ist.

**Zu beachten:** Fertige Bewegungsdaten gibt es nicht. Jeder Verlauf wird von Hand recherchiert, deshalb einer nach dem anderen.

## Phase 8: Handy-App

**Ziel:** Die Aufnahme läuft auch bei gesperrtem Bildschirm.

- [ ] Tauri-App mit derselben Oberfläche und demselben Rust-Kern
- [ ] Eigenes Plugin für GPS im Hintergrund: Kotlin für Android, Swift fürs iPhone
- [ ] Android-App als Datei zum Installieren, Play Store später
- [ ] iPhone nur, wenn ein Mac zum Bauen da ist

**Fertig, wenn:** eine zweistündige Wanderung mit gesperrtem Bildschirm ohne Lücke aufgezeichnet ist.

---

## Bewusst später

- Automatisch erzeugte Rundwanderungen
- Touren mit anderen teilen
- Weitere Sprachen neben Deutsch
- Aktuelle Veranstaltungen am Weg

## Offene Punkte

| Frage | Nötig für |
|---|---|
| Android oder iPhone? | Phase 5 (Test), Phase 8 |
| Dürfen wir Texte aus dem armasuisse-Inventar übernehmen? | Phase 1, Phase 7 |
| Dürfen wir die Wanderland-Routen dauerhaft speichern oder nur anzeigen? | Phase 2 |
| Wie viele Kartenkacheln erlaubt swisstopo zum Speichern unterwegs? | Phase 5 |
