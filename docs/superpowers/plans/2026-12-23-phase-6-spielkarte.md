# Phase 6: Spiel-Karte

**Ziel:** Eine eigene 3D-Ebene, die Lust aufs Losgehen macht: Nebel liegt über der Schweiz und lichtet sich, wo du warst.

**Vorgabe:** [Umsetzungsphasen](../../PHASEN.md#phase-6-spiel-karte)

## Entscheide

- **Dieselbe Karte, kein zweites Fenster:** Ein Knopf kippt die Karte und tauscht die Ebenen. Auswahl, Tour, Aufnahme und Suche laufen weiter.
- **Alles abgeleitet, nichts Neues gespeichert:** Der Spielstand entsteht aus Aufnahmen, abgehakten Wanderungen und besuchten Orten. Darum stimmt er auch nach dem Abgleich mit dem Konto.
- **Kein neues Paket:** Die Modelle haben nur Punkte, Normalen und Farben. Ein kleiner Leser und Zeichner für WebGL reicht, three.js wäre grösser als der Rest von Maply.
- **Erst auf Knopfdruck laden:** Code, Modelle, Gelände und Kartenstil kommen erst beim Einschalten. Die normale Karte bleibt so schnell und so hell wie bisher.
- **Militär bleibt Zusatz:** Bunker, Schlachtfelder und ihr Abzeichen erscheinen nur, wenn sie unter «Geschichte und Militär» eingeschaltet sind.
- **Gelände:** Höhenkacheln von [Mapterhorn](https://mapterhorn.com/data-access), für die Schweiz aus swissALTI3D. Kartenstil aus den Vektorkacheln von swisstopo. Fällt das Gelände aus, bleibt die Karte flach und brauchbar.

## Regeln

- **Nebel:** lichtet sich 1 km um jede Linie und jeden besuchten Ort, auf der Übersicht mindestens 20 Pixel, damit man es sieht.
- **Aufgedeckt:** Zahl der Kilometerquadrate der Landeskarte (LV95), durch die du gekommen bist.
- **Gesammelt:** besuchte Orte und alles höchstens 150 m neben einem gegangenen Weg. Gesammelte Orte sind farbig und bekommen ein Steinmännchen, die anderen sind blass.
- **Abzeichen:** drei Stufen pro Thema, dazu alle 26 Kantone.

## Aufgaben

- [x] `blender/build_models.py`: Denkmal, Schlachtfeld, Steinmännchen, Museum, See, Skilift, Stern; höchstens 100 KB pro Modell
- [x] `crates/core/src/fog.rs`: `Fog::new(lonlat, starts)`, `tile(z, x, y) -> RGBA`, `squares() -> u32`; `along` überspringt weit entfernte Orte; Tests für frei, bedeckt, Nahtstellen zwischen Kacheln und Kilometerquadrate
- [x] `web/src/modelle.ts`: GLB lesen, Modelle auf dem Gelände zeichnen, Treffer beim Antippen
- [x] `web/src/spiel.ts`: Quellen, Ebenen, Gelände und Nebel ein- und ausschalten
- [x] `web/src/spielrechnung.ts` und `web/src/Spielstand.tsx`: Gesammeltes, Abzeichen, Kantone
- [x] Knopf auf der Karte, Datenschutzseite mit Mapterhorn, README, Phasen

## Prüfung

- 122 abgehakte Wanderungen: Einschalten blockiert höchstens eine Viertelsekunde (vorher 12,7 s)
- Eine Aufnahme lichtet den Nebel sichtbar
- Ein- und Ausschalten mehrmals: normale Karte danach unverändert, keine Fehler
- Grösse der Startdateien vorher und nachher gleich, Spiel-Dateien laden erst auf Knopfdruck
- Militär aus: kein Bunker, kein Schlachtfeld, kein Abzeichen dazu
- PC, 375 px, hell und dunkel; Bilder pro Sekunde messen
- Auf dem echten Handy: flüssig? (macht der Benutzer)
