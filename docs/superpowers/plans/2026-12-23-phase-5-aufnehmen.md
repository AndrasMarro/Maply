# Phase 5: Aufnehmen

**Ziel:** Eine Tour mit dem Handy aufzeichnen und danach sehen, was man gemacht hat und was am Weg lag.

**Grenzen:** GPS gibt es im Browser nur, solange Maply sichtbar ist ([Geolocation, W3C](https://www.w3.org/TR/geolocation/)). Drückt man die Sperrtaste, entsteht eine Lücke. Sie wird angezeigt und nicht versteckt. Der Rest folgt in Phase 8.

## Entscheide

- **Rohdaten zuerst:** Jeder GPS-Punkt landet sofort in IndexedDB. Erst wenn die fertige Tour gespeichert ist, verschwinden sie. Neu laden, Absturz und fehlender Empfang kosten höchstens die Zeit, in der Maply zu war.
- **Keine Pausentaste:** Pausen erkennt Maply am Tempo. Eine vergessene Taste ist der häufigste Grund für kaputte Aufnahmen.
- **Eine Rechnung für alles:** Anzeige unterwegs, Rückblick und GPX mit Zeiten laufen durch dieselbe Rust-Funktion.
- **Höhen von swisstopo:** GPS-Höhen schwanken stark. Sie zählen nur, wo swisstopo keine kennt.
- **Offline-Karte sparsam:** Nur ein Streifen von 500 m um eine Tour, höchstens 1000 Kacheln, nach 30 Tagen zuerst wieder aus dem Netz. Der Bund nennt keine Kachelzahl, verlangt aber faire Nutzung und dass Zwischenspeicher aktuell bleiben ([Bedingungen](https://www.geo.admin.ch/en/general-terms-of-use-fsdi), [Kacheln](https://docs.geo.admin.ch/visualize-data/xyz.html)).

## Aufgaben

1. **`crates/core/src/track.rs`:** `clean_track(fixes)` mit fünf Zahlen pro Punkt (Sekunden, Länge, Breite, Genauigkeit, Höhe). Glättet vorwärts und rückwärts, gewichtet nach Genauigkeit, bremst Ausreisser. Ergebnis: Linie, Meter, Sekunden, Höhen, Zeit in Bewegung, Lücken.
   Tests: Rauschen verlängert die Strecke höchstens um 5 %, Stehen ergibt keine Strecke, ein Sprung zählt nicht, eine Lücke wird gemeldet, unsortierte und doppelte Punkte schaden nicht.
2. **`gpx.rs`:** Zeiten lesen und schreiben. Test: schreiben und wieder lesen ergibt dieselben Zeiten, auch mit Zeitzone.
3. **`tiles.rs`:** `tiles_along(linie, von, bis, rand)`. Test: Start und Ziel sind abgedeckt, nichts doppelt.
4. **`spur.ts`, `aufnahme.ts`:** aufnehmen, sichern, nach dem Neuladen weiterlaufen, auswerten.
5. **`Aufnahmeblatt.tsx`:** Knopf auf der Karte, Anzeige unterwegs, Taschenmodus, Abschluss.
6. **Rückblick** in `Tourenseite.tsx` und `Hoehenprofil.tsx`: Zeiten, Tempo, Steigung, wann man wo vorbeikam. Dazu «Geschichte und Militär am Weg», zugeklappt.
7. **`kartenspeicher.ts`, `sw.js`:** Karte einer Tour speichern, ohne Empfang zeigen, löschen.
8. **Datenschutzseite, README, Phasenübersicht.**

## Prüfen

- Zweistündige Wanderung mit künstlichem GPS samt Rauschen, Pause und Lücke
- Neuladen mitten in der Aufnahme, vergessene Aufnahme vom Vortag, Ende ohne Empfang
- GPS verweigert, Bildschirm lässt sich nicht wach halten
- Karte ohne Netz bei hoher und tiefer Zoomstufe
- PC, 375 px, hell und dunkel

**Nur auf dem echten Handy prüfbar:** GPS-Qualität, Akku, Taschenmodus in der Tasche.
