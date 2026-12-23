# Phase 3 «Planen und vorbereiten»: Detailplan

**Ziel:** Du planst eigene Routen auf der Karte und weisst, was dich unterwegs erwartet.

**Aufbau:** Eine geplante oder importierte Tour hat dieselbe Form wie eine vorgeschlagene Wanderung (`Wanderung`). So gelten Tourenseite, Höhenprofil, Orte am Weg, Anreise, Wetter und GPX für beide. Rust rechnet und liest GPX, TypeScript zeigt an.

**Grundlage:** [Phasenübersicht](../../PHASEN.md), Phase 3, dazu zwei Wünsche vom 23.12.2026: mehr von swisstopo, und die Karte bleibt im dunklen Design hell.

## Entscheide

| Thema | Entscheid | Grund |
|---|---|---|
| Wegsuche | OSRM vom FOSSGIS, bei Ausfall Valhalla | BRouter brach im Test zwei von fünf Anfragen ab, die anderen dauerten 5 bis 10 Sekunden |
| Schwierigkeit | Farben der amtlichen Wegkarte geben den Rahmen vor (gelb T1, rot T2 bis T3, blau ab T4), OpenStreetMap verfeinert | Die Schnittstelle benennt nur Alpinwanderwege, der ganze Datensatz hat 198 MB. Bei Widersprüchen lag im geprüften Fall (ViaSbrinz) die amtliche Karte richtig |
| Wetter | Open-Meteo, ein Ort pro Stunde unterwegs | Temperatur, UV, Wind und Regen ohne Schlüssel |
| Wasser | 0,5 l pro Stunde, ab gefühlt 26 °C 0,75 l, ab 32 °C 1 l | [Bergwelten](https://www.bergwelten.com/a/was-tun-bei-hitze-am-berg) nennt 0,5 bis 1 l pro Stunde |
| Leistungskilometer | km + Aufstieg/100 + steiler Abstieg/150 | [ich-geh-wandern.de](https://www.ich-geh-wandern.de/leistungskilometer-beim-wandern), «steil» ab 20 % |
| Tageslicht | in Rust gerechnet | gilt auch ohne Empfang und über die Vorhersage hinaus |
| GPX | in Rust mit `roxmltree` | dort testbar, das Paket lehnt gefährliche XML-Tricks von sich aus ab |
| Ohne Internet | kleiner Service Worker von Hand | App und Touren öffnen sich, Kartenkacheln kommen in Phase 5 |

## Aufgaben

1. **Karte hell im dunklen Design:** Farben fest im Kartenstil, `faerbe` fällt weg.
2. **Rust-Kern:** `line` (vereinfachen, kodieren, gleichmässig verteilen), `paths` (`OfficialPaths`), `gpx` (`read_gpx`, `write_gpx`), `tips` (`minutes_along`, `performance_km`, `sun_times`, `tips`), je mit Tests.
3. **Datenprogramm:** fehlende Schwierigkeiten aus der amtlichen Wegkarte, `wanderungen.json` neu.
4. **Ebenen von swisstopo:** Haltestellen, Sperrungen, Schiessgebiete, Hangneigung, Wildruhezonen, historische Wege, Reliefkarte.
5. **Planen:** Reiter mit Wegpunkten per Klick oder Suche, ziehen, einfügen, entfernen, umkehren, zum Start zurück; laufend Länge, Höhenmeter, Zeit und Profil.
6. **Touren:** auf dem Gerät speichern, bearbeiten, löschen, GPX importieren und exportieren.
7. **Wetter auf der Tourenseite:** Startzeit und Pausen, Tabelle pro Stunde, Wassermenge, Warnungen zu Hitze, Kälte, UV, Sturm, Gewitter, Dunkelheit, Sperrungen und Schiessbetrieb.
8. **Service Worker**, danach Prüfung am PC, in 375 × 812 und ohne Netz.

## Darauf achten

- Ein Dienst fällt aus: Die Punkte bleiben, eine Meldung sagt, was fehlt.
- Schnelles Klicken: Nur der letzte Stand zählt, kein altes Ergebnis überschreibt das neue.
- GPX aus fremder Quelle: kaputtes XML, leere Strecke, Tausende Punkte, Namen mit `<` und `&`.
- Ein Datum ausserhalb der Vorhersage: keine Zahlen erfinden, Tageslicht und Grundwert fürs Wasser bleiben.
- Bearbeiten einer gespeicherten Tour darf nicht die alte Linie zeigen.
