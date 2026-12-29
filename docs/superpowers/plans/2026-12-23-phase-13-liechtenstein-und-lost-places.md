# Phase 13: Liechtenstein und Lost Places

**Ziel:** Liechtenstein als drittes Land, Bilder die laden, dazu Kirchen, Staatsbauten und verlassene Orte.

**Vorgaben:** keine neuen Pakete, keine Schlüssel im Browser, freie Bilder mit Urheber und Lizenz, militärische Orte bleiben beim ersten Besuch aus.

## Entscheide

- [x] **Warum Bilder fehlten:** Über 80 Prozent der Orte hatten weder Artikel noch Bild in den Daten. Die App suchte dann live bei Wikimedia Commons nach Fotos in der Nähe. Diese Suche ist langsam und sperrt nach etwa 16 Anfragen.
- [x] **Bild in den Daten:** `crates/data/src/bilder.rs` trägt den Dateinamen aus OpenStreetMap oder Wikidata schon beim Aufbereiten ein. Es zählt das eigene Bild, sonst eines mit passendem Namen bis 80 m oder eines direkt daneben. Ein Bild gilt nur im Umkreis von 20 km um den Eintrag, sonst zeigt jede Filiale den Hauptsitz.
- [x] **Ersatz:** `Ortsbild.tsx` zeigt ohne Foto das amtliche Luftbild. Google Maps bleibt ein Link, denn die Fotos brauchen einen Schlüssel mit hinterlegter Zahlung und dürfen nicht gespeichert werden.
- [x] **Liechtenstein:** eigenes Land `li` mit einem einzigen Gebiet `FL`. Karten, Suche, Höhen und Fahrplan kommen aus der Schweiz, denn deren Dienste decken das Land ab. Beim Verschieben der Karte wechselt Maply erst ab Zoom 10 dorthin.
- [x] **Neue Arten:** `kirche` braucht einen Eintrag in Wikidata und einen Artikel oder ein Bild. `staat` richtet sich nach dem Namen, weil auch Passbüros als Behörde eingetragen sind. Bei Behörden und Banken zählt die Bekanntheit des Artikels nicht, denn bekannt ist das Amt und nicht das Haus.
- [x] **Lost Places:** aus OpenStreetMap und von Hand (`crates/data/hand.json`), mit Zugang und kurzem Text. Weiler ohne Gebäude und abgebrochene Bauten fallen weg.

## Von Zeit zu Zeit

`hand.json` prüfen: Wird ein Hotel umgebaut oder wieder geöffnet, stimmen Text und Zugang nicht mehr. Beim Grand Hôtel Locarno ist die Eröffnung für 2027 angekündigt.
