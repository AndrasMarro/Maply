# Phase 2: Wanderungen, Kantone und Merkliste

> Umsetzung direkt in einer Sitzung (superpowers:executing-plans). Grundlage: `docs/PHASEN.md`, Phase 2, und die Wünsche vom 23.12.2026.

**Ziel:** Maply schlägt echte Wanderungen vor, zeigt Kanton, Schwierigkeit und Anreise, hebt einzelne Kantone hervor und merkt sich, was du noch vorhast.

**Aufbau:** `maply-data` holt Wanderland-Etappen, Kantonsgrenzen und neue Ortsarten und schreibt fertige Dateien. Fahrplan, Sperrungen, Fotos und Fusswege fragt der Browser erst, wenn du etwas öffnest.

## Regeln

- Rust rechnet, TypeScript zeigt. Keine neuen Pakete.
- Alles Persönliche bleibt auf dem Gerät (`localStorage`), bis Phase 4 das Konto bringt.
- Texte aus fremden Quellen nie als HTML einsetzen, Links nur mit http(s).
- Jede Quelle wird genannt. Fällt eine aus, bleibt der Rest benutzbar.
- Militärisches bleibt standardmässig aus. Schweizer Rechtschreibung.

## Quellen

| Was | Woher | Geprüft |
|---|---|---|
| 976 Wanderland-Etappen | `ch.astra.wanderland`, freie Nutzung mit Quellenangabe (opendata.swiss) | Geometrie zusammenhängend, Richtung stimmt mit dem Titel |
| Höhenprofil | `profile.json` von swisstopo | 0,2 s pro Etappe |
| Schwierigkeit T1 bis T6 | `sac_scale` aus OpenStreetMap | rund 27 000 Wege ab T2. `hikingtype` von swisstopo ist fast überall leer |
| Bahnhof oder Bus am Start | OpenStreetMap | |
| Kantone | swissBOUNDARIES3D | 26 Flächen |
| Sperrungen | `ch.astra.wanderland-sperrungen_umleitungen`, live | Göschenen–Andermatt: 02.11.2026 bis 14.05.2027 |
| Verbindungen | transport.opendata.ch, live | ohne Schlüssel, aus dem Browser erlaubt |
| Fussweg für Ideen | routing.openstreetmap.de, live | BRouter war erneut überlastet |
| Murtenlauf | Verlauf nach Angabe des Veranstalters auf OSM-Wege gelegt | im Mittel 1,6 m daneben, offiziell 17,17 km |

## Aufgaben

- [ ] **1. Datenprogramm, Orte:** Arten `erlebnis`, `natur`, `ski` (in `orte.json`), `wirtschaft`, `unterkunft` (eigene Dateien, erst bei Bedarf geladen). Jeder Ort bekommt `kanton`. Tests: Zuordnung der Tags, Punkt in Fläche mit Loch.
- [ ] **2. Datenprogramm, Wanderungen:** `maply-data <Ziel> wanderungen` schreibt `wanderungen.json`. Pro Etappe Titel zerlegt, Linie vereinfacht, Profil, Wanderzeit aus `maply-core`, Schwierigkeit, Kantone, Haltestelle an Start und Ziel. Tests: Titel mit Klammern, Linie kodieren, Schwierigkeit an parallelem und querendem Weg.
- [ ] **3. Rechenkern:** `along(line, lonlat, max_m)` für Orte am Weg, `to_lv95` für swisstopo. Tests mit bekannten Punkten.
- [ ] **4. Kantone:** Auswahl per Liste oder Klick auf der Übersicht. Der Rest der Karte tritt zurück, Orte und Wanderungen folgen, dazu Höhepunkte mit Bild.
- [ ] **5. Infofenster:** `<dialog>` mit ganzem Artikel in Abschnitten und Fotos zum Durchblättern, je mit Urheber und Lizenz.
- [ ] **6. Merkliste:** Orte, Wanderungen, Ideen und eigene Einträge mit Jahreszeit, Notiz und Haken. Was jetzt passt, steht oben.
- [ ] **7. Jahreszeiten:** Ideen und Vorschläge richten sich nach heute oder einer gewählten Jahreszeit. Skigebiete nur im Winter.
- [ ] **8. Wanderungen:** Liste mit Filtern (Dauer, Länge, Aufstieg, Schwierigkeit, mit dem Zug), Tourenseite mit Profil, Orten und Wirtschaften am Weg, Saison und Sperrungen.
- [ ] **9. Anreise:** nächste Haltestellen mit Verkehrsmittel, Hin- und Rückreise ab dem eigenen Startort.

## Darauf besonders achten

1. Ein Kanton mit Exklaven (Freiburg, Appenzell Innerrhoden): alle Teile hervorheben, Löcher frei lassen.
2. Alte gespeicherte Auswahl aus Phase 1: Neue Arten erscheinen trotzdem.
3. Fahrplan, Fotos oder Sperrungen antworten nicht: klare Meldung, Rest bleibt.
4. Zwei Orte schnell nacheinander geöffnet: Die Antwort zum ersten darf nicht beim zweiten landen.
5. Schwierigkeit fehlt in OpenStreetMap: nicht als leicht ausgeben.
