# Phase 9: Österreich

**Ziel:** Maply funktioniert in Österreich so wie in der Schweiz.

**Vorgabe:** [Umsetzungsphasen](../../PHASEN.md#phase-9-österreich)

## Entscheide

- **Ein Land auf einmal:** Oben wählt man Schweiz oder Österreich. Karte, Orte, Wanderungen, Suche und Ausflugsideen gelten für dieses Land. Öffnet man etwas Gespeichertes aus dem anderen Land, wechselt Maply von selbst.
- **Eigene Dateien:** Österreich liegt unter `daten/at/` und lädt erst, wenn man es wählt. Die Schweizer Dateien behalten Namen und Inhalt.
- **Bundesländer statt Kantone:** Im Code bleibt das Feld `kanton`. Die Kürzel (NÖ, Sbg, Tir …) sind andere als die der Kantone, darum weiss Maply aus dem Kürzel auch das Land.
- **Höhen überall gleich gerechnet:** Der Rechenkern liest Geländekacheln von Mapterhorn. Das Datenprogramm und der Browser nutzen dieselbe Funktion. In der Schweiz bleibt swisstopo die erste Wahl.
- **Wanderungen aus OpenStreetMap:** Ein amtliches Verzeichnis wie Wanderland gibt es nicht. Genommen werden benannte Routen, die sich zu einer durchgehenden Linie zusammensetzen lassen, pro Gegend die am besten beschriebenen.
- **Schwierigkeit nur, wenn sie bekannt ist:** Fehlt sie auf mehr als einem Drittel der Pfade, steht bei der Tour «unbekannt».

## Quellen

| Thema | Schweiz | Österreich |
|---|---|---|
| Karte | swisstopo | basemap.at (CC BY 4.0) |
| Wegmarkierungen | swisstopo | Waymarked Trails |
| Orte | OpenStreetMap, Wikidata, Armee | OpenStreetMap, Wikidata |
| Wanderungen | ASTRA | OpenStreetMap |
| Höhen | swisstopo | Mapterhorn |
| Ortssuche | geo.admin.ch | Photon (OpenStreetMap) |
| Fahrplan | transport.opendata.ch | Transitous |
| Spiel-Karte | swisstopo | OpenFreeMap |
| Sperrungen, Schiessplätze | ASTRA, Armee | keine offene Quelle, Maply sagt das bei der Tour |

[Transitous](https://transitous.org/api/) erlaubt offene, nicht-kommerzielle Projekte mit wenig Anfragen und verlangt einen Link auf die Quellen. Verbindungen fragt Maply nur auf Knopfdruck ab, die nächsten Haltestellen beim Öffnen eines Orts.

## Schnittstellen

- Rechenkern: `Terrain::new(zoom, size)`, `add(x, y, rgba)`, `profile(lonlat, count)` gibt Distanz und Höhe abwechselnd
- Datenprogramm: `maply-data <Ziel>` und `maply-data <Ziel> wanderungen` wie bisher, mit `at` davor für Österreich: `maply-data <Ziel> at wanderungen`
- Web: `land.ts` mit `Land`, `LAENDER` und `landVon(kuerzel)`

## Aufgaben

- [x] Rechenkern: Höhenprofil aus Geländekacheln, gegen swisstopo geprüft (32 Touren, Aufstieg in der Mitte 0 bis 1 % daneben)
- [x] Datenprogramm: Bundesländer, Orte und Schlachten für Österreich
- [x] Datenprogramm: Wanderungen aus OpenStreetMap
- [x] Web: Land in der Auswahl, Umriss, Grundkarten, Ebenen, Karte ohne Empfang
- [x] Web: Suche, Anreise, eigene Touren, Spiel-Karte und Zähler für beide Länder
- [x] README, Phasen, Datenschutz

## Prüfung

- Burgen im Umkreis von 20 km um Salzburg, darunter Hohensalzburg
- Suche findet Hallstatt, Anreise ab Salzburg zeigt Verbindungen
- Eigene Route in Österreich mit Höhenprofil, Bundesland und GPX
- Ausflugsideen, «Hier war ich» und Spielstand in beiden Ländern, Wechsel über die Merkliste
- Schweiz: gleiche Dateien und gleich viele Daten beim Start wie vorher
- PC und Handygrösse ohne Fehler in der Konsole
