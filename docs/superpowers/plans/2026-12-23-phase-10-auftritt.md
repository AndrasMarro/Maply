# Phase 10: Auftritt

**Ziel:** Maply bedient sich einfacher und macht mehr Spass: neue Knöpfe und Fenster, Fotos zum Antippen, ein Auftritt für jeden Kanton und jedes Bundesland, mehr Wien, ein Changelog und ein Video.

**Leitplanken:** keine neuen Pakete, keine fremden Schriften, Bewegung nur ohne «Bewegung reduzieren», kein Ton. Der Auftritt lehnt sich an Kampfspiele an, übernimmt aber keine Bilder, Namen oder Logos daraus. Militärisches bleibt ausgeschaltet, die Karte bleibt im dunklen Design hell.

## Aufgaben

- [x] **Wien:** `WIEN` in `main.rs` holt Kirchen, Theater, Parks, Märkte, Friedhöfe, Bäder, Heurige und Würstelstände dazu. `stadt()` in `osm.rs` gibt ihnen eine Art. Alle Stadtwanderwege kommen mit, auch über `PRO_FELD` hinaus. Mehr Höhepunkte in `tipps-at.txt`.
- [x] **Zurück:** `stapel.ts` hält für alles Offene einen Eintrag im Verlauf des Browsers. So schliessen Zurück-Taste und Wischgeste zuerst das Offene. `Zurueck.tsx` ist der neue Knopf, er bleibt beim Scrollen oben stehen und sagt, wohin er führt.
- [x] **Fenster:** `Fenster.tsx` als gemeinsamer Rahmen für Fotos, Kantonswahl, Changelog und Hilfe.
- [x] **Knöpfe:** Zeichen und Text statt langer Zeilen, Arten als antippbare Felder, Länderwahl mit genug Abstand.
- [x] **Bilder:** Jedes Bild öffnet das Fenster mit allen Fotos, ein Klick aufs Foto zeigt es gross. Jeder Ort hat einen Link zu Google Maps.
- [x] **Grenzen:** Kantone und Bundesländer auf jeder Zoomstufe sichtbar, mit Namen auf der Übersicht.
- [x] **Auftritt:** `Kantonswahl.tsx` zeigt alle Umrisse zur Auswahl, `Auftritt.tsx` stellt den gewählten vor: Umriss mit Foto, Name, Kennzahlen und drei Höhepunkte. Farben und Sprüche stehen in `auftritte.ts`.
- [x] **Changelog und Video:** zwei Knöpfe unten rechts auf der Karte.
- [x] **Android-App** neu bauen, Version 0.2.0.

## Prüfen

- Zurück-Taste des Browsers: Ort über Wanderung über Übersicht, Fenster offen, Wechsel des Landes
- Auftritt mit und ohne Bewegung, ohne Fotos, in Handygrösse
- Schweizer Ortsdateien unverändert
