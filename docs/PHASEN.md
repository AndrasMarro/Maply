# Maply: Umsetzungsphasen

Maply ist eine normale Wander-App für die Schweiz und Österreich. Geschichte und Militär sind ein zuschaltbares Extra, nicht das Thema der App.

| Phase | Ergebnis | Umfang | Stand |
|---|---|---|---|
| [0 Fundament](#phase-0-fundament) | Karte ist online, Rust läuft im Browser | klein | online, am Handy zu prüfen |
| [1 Karte und Orte](#phase-1-karte-und-orte) | Orte finden, filtern und nachlesen | gross | online, am Handy zu prüfen |
| [2 Wanderungen](#phase-2-wanderungen-vorschlagen) | Vorschläge, bekannte Strecken, Anreise | mittel | online, am Handy zu prüfen |
| [3 Planen](#phase-3-planen-und-vorbereiten) | Eigene Routen, Wetter, Wasser, GPX | gross | online, am Handy zu prüfen |
| [4 Konto](#phase-4-konto) | Login, Touren auf allen Geräten | mittel | online, Supabase fehlt noch |
| [5 Aufnehmen](#phase-5-aufnehmen) | Tour aufzeichnen und auswerten | gross | online, echte Wanderung fehlt noch |
| [6 Spiel-Karte](#phase-6-spiel-karte) | 3D-Karte zum Aufdecken und Sammeln | mittel | online, am Handy zu prüfen |
| [7 Geschichte](#phase-7-geschichte-animiert) | Animierte Schlachten und Feldzüge | mittel | online, am Handy zu prüfen |
| [8 Handy-App](#phase-8-handy-app) | Aufnahme bei gesperrtem Bildschirm | gross | Fassung 0.2.0 gebaut, ruht seit 1. Januar 2027 |
| [9 Österreich](#phase-9-österreich) | Karte, Orte und Wanderungen auch für Österreich | mittel | online, am Handy zu prüfen |
| [10 Auftritt](#phase-10-auftritt) | Neue Oberfläche, Auftritt pro Kanton, mehr Wien | mittel | online, am Handy zu prüfen |
| [11 Wien und Schlachten](#phase-11-wien-und-schlachten) | Schlachten für Österreich, lebendigere Animation, U-Bahn und Denkmäler in Wien | mittel | online, am Handy zu prüfen |
| [12 Film, Fahnen und Christkindlmärkte](#phase-12-film-fahnen-und-christkindlmärkte) | Schlachten als Film, beide Länder auf einer Karte, Fahnen, Hymnen und Märkte | gross | online, am Handy zu prüfen |
| [13 Liechtenstein und Lost Places](#phase-13-liechtenstein-und-lost-places) | Drittes Land, verlässliche Bilder, Kirchen, Staatsbauten und Lost Places | mittel | online, am Handy zu prüfen |
| [14 Kartenpunkte](#phase-14-kartenpunkte) | Orte als Nadeln mit Namen, die wichtigen zuerst | klein | online, am Handy zu prüfen |
| [15 Navigation und Wanderansicht](#phase-15-navigation-und-wanderansicht) | Weniger Menüs, nur der gewählte Weg auf der Karte, leisere Klänge | mittel | online, am Handy zu prüfen |
| [16 Festungen, Figuren und Klang](#phase-16-festungen-figuren-und-klang) | Verteidigungsanlagen mit Baugeschichte, neue 3D-Modelle, Figuren in den Schlachten, neue Klänge | gross | online, am Handy zu prüfen |
| [17 Schlachten und Browser](#phase-17-schlachten-und-browser) | Sieben neue Schlachten, vom Denkmal direkt in die Schlacht, Test in allen Browsern | mittel | online, am Handy zu prüfen |
| [18 Ausflüge](#phase-18-ausflüge) | Festungen zum Besichtigen, Vorschlag nach Wetter und Zug, Runden ab Bahnhof, Touren per Link, vier Schlachten | mittel | online, am Handy zu prüfen |

**Reihenfolge:** Phase 7 und Phase 9 brauchen nur Phase 1 und lassen sich vorziehen. Phase 6 braucht für das Aufdecken die Aufnahmen aus Phase 5. Alle anderen bauen aufeinander auf.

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
- [x] GitHub Actions: testen, bauen, veröffentlichen
- [ ] Als Web-App auf dem Handy installierbar (vorbereitet, am Handy zu prüfen)

**Fertig, wenn:** `https://andrasmarro.github.io/Maply/` am PC und am Handy die Landeskarte zeigt und die Rust-Tests in GitHub Actions grün sind.

**Brauche ich von dir:** Repo öffentlich, in den GitHub-Einstellungen unter Pages «GitHub Actions» wählen, Rust samt Microsoft C++ Build Tools installieren.

## Phase 1: Karte und Orte

**Ziel:** Du findest ohne Ortskenntnis, was es in einer Gegend zu sehen gibt.

- [x] Ebenen: Landeskarte, Luftbild, Wanderwege, Dufourkarte, Siegfriedkarte
- [x] `crates/data/`: Rust-Programm, das OpenStreetMap, Wikidata und das Inventar der Armee zu Kartendateien aufbereitet
- [x] Orte: Burgen und Schlösser, Ruinen, Denkmäler, Aussichtspunkte, Hütten, Museen, Trinkwasser
- [x] Extra «Geschichte und Militär»: Bunker, Panzersperren, Kriegsdenkmäler, Schlachtorte
- [ ] Sperrstellen als eigene Ebene: Es fehlt eine offene Quelle mit Koordinaten. Ihre Bunker und Panzersperren sind einzeln auf der Karte.
- [x] Filter nach Art, Umkreis und «hat einen Text»; deine Auswahl bleibt gespeichert
- [x] Ortskarte mit Wikipedia-Text, Bild und Quelle
- [x] Bunker mit Hinweis «öffentlich», «nur von aussen», «mit Bewilligung» oder «unbekannt»
- [x] Suche nach Orten und Adressen
- [ ] Orte jeden Montag automatisch erneuern (eingerichtet, am 28. Dezember 2026 antwortete OpenStreetMap nicht, die bisherigen Orte blieben online)

**Danach dazugekommen:**

- [x] Ausflugsideen: drei verdeckte Karten für die Umgebung, einen Tag und ein Wochenende, täglich neu
- [x] «Hier war ich»: besuchte Orte mit Datum, grünem Haken auf der Karte und Übersicht
- [x] Helles und dunkles Design, folgt dem Gerät oder deiner Wahl
- [x] Beim Rauszoomen steht die Schweiz als Insel da, ohne leere Kartenränder

**Fertig, wenn:** du alle Burgen im Umkreis von 20 km anzeigen kannst, das Suworow-Denkmal mit Text aufgeht und beim ersten Besuch keine Militär-Ebene sichtbar ist.

**Nachgetragen:** Die Texte aus dem armasuisse-Inventar sind seit Phase 16 dabei.

## Phase 2: Wanderungen vorschlagen

**Ziel:** Maply schlägt passende Wanderungen vor und zeigt, wie du hinkommst.

- [x] Bekannte Strecken: Murtenlauf (17,17 km), Via Suworow, nationale, regionale und lokale Wanderland-Routen, zusammen 978 Wanderungen
- [x] Vorschläge in der Nähe, nach Standort, gewähltem Ort oder Kanton
- [x] Ausflugsideen aus Phase 1 mit echten Wegen statt Luftlinien und mit Übernachtung fürs Wochenende
- [x] Filter: Länge, Aufstieg, Dauer, Schwierigkeit T1 bis T6
- [x] Tourenseite: Höhenprofil, Wanderzeit, Sehenswürdigkeiten, Wirtschaften und Trinkwasser am Weg
- [x] Anreise und Rückreise mit Zug, Bus, Schiff und Seilbahn ab deinem Startort
- [x] Hinweis auf Saison und Sperrungen, wo bekannt

**Danach dazugekommen:**

- [x] Kantone: einen Kanton hervorheben, mit seinen Höhepunkten und Wanderungen; Kanton bei jedem Ort und jeder Route
- [x] Fenster mit dem ganzen Wikipedia-Text und Fotos zum Durchblättern
- [x] Merkliste mit Jahreszeit und eigenen Einträgen, Ideen und Vorschläge passend zur Jahreszeit
- [x] Neue Orte: Sehenswürdigkeiten, Natur, Skigebiete, Wirtschaften, Unterkünfte
- [x] Winterkarte, Winterwanderwege, Schneeschuhwege, Skilifte
- [x] Schwierigkeit aus der amtlichen Wegkarte von swisstopo (in Phase 3 ergänzt). Bei 12 von 978 Wanderungen fehlt sie noch.

**Fertig, wenn:** die Tour Göschenen–Andermatt über das Suworow-Denkmal Verbindungen ab Bern, Höhenprofil und die Orte am Weg zeigt.

**Zu beachten:** Bekannte Strecken werden fest hinterlegt. Der Routenplaner lieferte für Murten–Freiburg 21 statt 17,17 km.

## Phase 3: Planen und vorbereiten

**Ziel:** Du planst eigene Routen und weisst, was dich unterwegs erwartet.

- [x] Route per Klick oder Suche, folgt den Wegen von OpenStreetMap (OSRM, sonst Valhalla)
- [x] Höhenprofil, Wanderzeit, Leistungskilometer als Zusatzwert
- [x] Wetter zur Uhrzeit, zu der du dort bist: Temperatur, UV, Wind, Regen
- [x] Wassermenge nach Dauer und Hitze: 0,5 l pro Stunde, bei Hitze bis 1 l ([Quelle](https://www.bergwelten.com/a/was-tun-bei-hitze-am-berg)), dazu Brunnen am Weg
- [x] Warnungen: gesperrte Wanderwege, Schiessanzeigen, Hitze, Dunkelheit bei Ankunft
- [x] Touren auf dem Gerät speichern, GPX importieren und exportieren

**Danach dazugekommen:**

- [x] Mehr von swisstopo: Geländerelief, Haltestellen, historische Wege, Sperrungen, Schiessplätze, steile Hänge und Wildruhezonen als Ebenen
- [x] Die Karte bleibt im dunklen Design hell
- [x] Maply öffnet sich nach dem ersten Besuch auch ohne Internet, noch ohne Kartenbild
- [ ] GPX-Export in der swisstopo-App auf dem Handy öffnen (auf map.geo.admin.ch geprüft)

**Fertig, wenn:** eine geplante Tour nach Neuladen ohne Internet noch da ist, ihr GPX sich in der swisstopo-App öffnen lässt und die Wettertipps sich mit der Startzeit ändern.

**Zu beachten:** Open-Meteo ist nur für nicht-kommerzielle Nutzung kostenlos. Die Wegsuche läuft über Server des FOSSGIS e.V., die für kleine Projekte gedacht sind. BRouter brach im Test zu oft ab.

## Phase 4: Konto

**Ziel:** Deine Touren sind auf PC und Handy gleich.

- [x] SQL für die Einträge; jede Zeile ist nur für ihre Besitzerin oder ihren Besitzer lesbar (Row Level Security), mit Test für zwei Konten
- [x] Login mit Google und GitHub, ohne eigenes Passwort
- [x] Abgleich von Touren, Merkliste und besuchten Orten zwischen Gerät und Konto, auch nach Änderungen ohne Empfang
- [x] Alle Daten exportieren, Konto samt Daten löschen
- [x] Datenschutzseite
- [ ] Supabase-Projekt einrichten nach [Anleitung](SUPABASE.md)
- [ ] Mit echtem Login auf PC und Handy prüfen

**Fertig, wenn:** eine am PC geplante Tour am Handy erscheint und ein Test mit zwei Konten zeigt, dass keines die Touren des anderen lesen kann.

**Zu beachten:** Bis das Supabase-Projekt steht, bleibt die Anmeldung in der App unsichtbar. E-Mail und Passwort fehlen bewusst: Supabase verschickt ohne eigenen Mailserver [nur an Teammitglieder](https://supabase.com/docs/guides/auth/auth-smtp). Der Gratis-Plan [pausiert](https://supabase.com/docs/guides/platform/free-project-pausing) nach einer Woche mit wenig Nutzung.

## Phase 5: Aufnehmen

**Ziel:** Du zeichnest eine Tour auf und siehst danach, was du gemacht hast.

- [x] Aufnahme mit GPS, laufend gesichert, damit ein Absturz nichts löscht
- [x] Taschenmodus: Bildschirm bleibt an, ist aber schwarz und reagiert nur auf langes Halten
- [x] GPX-Import von Uhr oder anderer App als gleichwertiger Weg
- [x] Glättung ungenauer GPS-Punkte in Rust
- [x] Rückblick: Strecke, Steigung, Tempo, Höhengrafik
- [x] Rückblick: Sehenswürdigkeiten und historische Ereignisse am Weg
- [x] Karte einer Tour vorab für unterwegs ohne Empfang speichern
- [ ] Echte Wanderung von mindestens zwei Stunden aufnehmen, Akkuverbrauch notieren

**Fertig, wenn:** eine echte Wanderung von mindestens zwei Stunden ohne Lücke aufgezeichnet ist und der Akkuverbrauch notiert wurde.

**Grenze:** Drückst du die Sperrtaste, stoppt die Aufnahme im Browser. Das löst die Android-App aus Phase 8. Den Akkuverbrauch zeigt der Rückblick nur in Chrome auf Android an, sonst vorher und nachher ablesen.

## Phase 6: Spiel-Karte

**Ziel:** Eine eigene Ebene, die Lust aufs Losgehen macht.

- [x] 3D-Gelände mit eigenem Kartenstil
- [x] Modelle aus `models/` auf der Karte: Wegweiser, Berghütte, Burg, Teufelsbrücke, Bunker
- [x] Nebel, der sich dort lichtet, wo du warst: aufgenommene Touren, abgehakte Wanderungen und besuchte Orte
- [x] Je gesammelten Ort (aus «Hier war ich» oder höchstens 150 m neben deinem Weg) ein Steinmännchen
- [x] Medaillen nach Thema in drei Stufen, dazu alle 26 Kantone
- [x] Modelle für Denkmal, Schlachtfeld, Museum, See, Skigebiet und Sehenswürdigkeit ergänzen
- [ ] Auf dem echten Handy prüfen, ob die Karte flüssig läuft

**Fertig, wenn:** eine Aufnahme den Nebel sichtbar lichtet, die Karte auf deinem Handy flüssig läuft und die normale Karte dadurch nicht langsamer lädt.

**Budget:** höchstens 100 KB pro Modell. Das Bau-Skript bricht sonst ab.

## Phase 7: Geschichte animiert

**Ziel:** Schlachten und Feldzüge laufen auf der Karte ab, mit Text zu jedem Schritt.

- [x] Datenformat für Verläufe: Einheit, Weg, Zeit, Text, Quelle, Genauigkeit
- [x] Abspielen, Pause, Zeitleiste, einzelne Schritte
- [x] Suworow 1799 entlang der Via Suworow
- [x] Schlacht bei Murten 1476
- [x] Danach: Zürich 1799, Grauholz und Neuenegg 1798, Napoleon über den Grossen St. Bernhard 1800
- [x] Verteidigungsanlagen mit Baugeschichte aus dem armasuisse-Inventar (umgesetzt in Phase 16)
- [x] Aus jedem Verlauf direkt zur passenden Wanderung
- [x] Deutsche Namen für 13 Schlachten, die Wikidata nur auf Englisch, Französisch oder Italienisch kennt

**Fertig, wenn:** Suworows Zug von Airolo bis Ilanz abspielbar ist, jeder Schritt eine Quelle nennt und Unsicheres als ungefähr markiert ist.

**Zu beachten:** Fertige Bewegungsdaten gibt es nicht. Jeder Verlauf wird von Hand recherchiert, deshalb einer nach dem anderen.

## Phase 8: Handy-App

**Ziel:** Die Aufnahme läuft auch bei gesperrtem Bildschirm.

- [x] Tauri-App mit derselben Oberfläche und demselben Rust-Kern
- [x] GPS im Hintergrund für Android: eigener Dienst in Kotlin, der auch das Wegwischen der App überlebt
- [x] Karten ohne Empfang, Teilen-Menü für GPX und Zurück-Taste
- [x] Android-App als Datei zum Installieren
- [x] Test im Emulator auf GitHub: Aufnahme mit gesperrtem Bildschirm, auf Lücken geprüft
- [ ] Zwei Stunden wandern mit gesperrtem Bildschirm, auf dem echten Handy

**Fertig, wenn:** eine zweistündige Wanderung mit gesperrtem Bildschirm ohne Lücke aufgezeichnet ist.

**Grenzen:** App und Webseite haben getrennte Speicher. Touren gehen bis zum Konto nur als GPX hinüber. In der App gibt es noch keine Anmeldung, weil Google sie in eingebetteten Ansichten verbietet.

**Später:**

- Play Store, dafür braucht es ein Entwicklerkonto und einen eigenen Schlüssel
- iPhone, sobald ein Mac zum Bauen da ist, mit einem Dienst in Swift

## Phase 9: Österreich

**Ziel:** Maply funktioniert in Österreich so wie in der Schweiz.

**Detailplan:** [Phase 9](superpowers/plans/2026-12-23-phase-9-oesterreich.md)

- [x] Umschalter für das Land. Öffnet man Gespeichertes aus dem anderen Land, wechselt Maply von selbst
- [x] Karte, Luftbild und Relief von [basemap.at](https://basemap.at/), auch ohne Empfang
- [x] Orte aus OpenStreetMap und Wikidata, rund 72'000 in eigenen Dateien, dazu Höhepunkte für jedes Bundesland
- [x] 1424 Wanderungen aus OpenStreetMap mit Höhenprofil, Gehzeit und Haltestelle am Start
- [x] Orts- und Adresssuche, Anreise mit Bahn und Bus
- [x] Eigene Routen, Aufnahmen und GPX mit Höhen und Bundesland
- [x] Ausflugsideen, «Hier war ich», Spielstand und Spiel-Karte in beiden Ländern

**Fertig, wenn:** du alle Burgen im Umkreis von 20 km um Salzburg siehst, die Suche österreichische Orte findet und die Schweizer Ansicht gleich schnell lädt wie vorher.

**Grenzen:** Für Österreich gibt es kein offenes Verzeichnis der gesperrten Wege, Maply sagt das bei jeder Tour. Bei 119 Wanderungen ist die Schwierigkeit unbekannt. Ein Inventar der Kriegsdenkmäler wie jenes der Schweizer Armee fehlt, sie kommen aus OpenStreetMap. Verläufe zum Abspielen kamen mit Phase 11 dazu.

## Phase 10: Auftritt

**Ziel:** Maply bedient sich einfacher und macht mehr Spass.

**Detailplan:** [Phase 10](superpowers/plans/2026-12-23-phase-10-auftritt.md)

- [x] Neue Knöpfe, Reiter und Fenster. «Zurück» bleibt oben stehen, und die Zurück-Taste schliesst, was gerade offen ist
- [x] Jedes Bild öffnet alle Fotos und den ganzen Text, jeder Ort hat einen Link zu Google Maps
- [x] Grenzen und Namen der Kantone und Bundesländer auf der Karte
- [x] Auftritt für alle 26 Kantone und 9 Bundesländer, mit Umriss, Kennzahlen und Höhepunkten
- [x] Wien mit über 900 zusätzlichen Orten, 20 neuen Höhepunkten und allen Stadtwanderwegen
- [x] Changelog und Video unten rechts auf der Karte
- [x] Android-App 0.2.0 mit Österreich und der neuen Oberfläche

**Fertig, wenn:** du am Handy ohne Suchen einen Kanton wählst, seine Fotos durchgehst und mit der Zurück-Taste wieder zur Übersicht kommst.

## Phase 11: Wien und Schlachten

**Ziel:** Österreich hat eigene Schlachten zum Abspielen, alle Verläufe wirken lebendiger, und in Wien findest du mit der U-Bahn zu den Denkmälern.

**Detailplan:** [Phase 11](superpowers/plans/2026-12-23-phase-11-wien-und-schlachten.md)

- [x] Wien 1683, Dürnstein 1805, Aspern, Wagram und Bergisel 1809 zum Abspielen, mit Text, Quellen und passender Wanderung
- [x] Für beide Länder: Truppenzeichen, Pfeile, gestaffelte Züge, aufblitzende Gefechte, ein Auftritt vor dem Start und das Ergebnis am Schluss
- [x] U-Bahn, S-Bahn, Strassenbahn und Badner Bahn auf der Karte, aus den offenen Daten der Stadt Wien
- [x] Jede Station zeigt ihre Linien und was es rundherum zu sehen gibt, jeder Ort in Wien die nächste U-Bahn-Station
- [x] Denkmäler und Gedenktafeln der Stadt Wien, viele mit Inschrift
- [x] Umkreis auch mit 1 und 2 km, passend für die Stadt

**Fertig, wenn:** du am Handy am Stephansplatz auf die U-Bahn-Station tippst, ein Denkmal in der Nähe öffnest und seine Inschrift liest.

**Grenzen:** Genaue Bewegungsdaten der Truppen gibt es nicht. Geschätzte Wege sind gestrichelt. Buslinien stehen bei den Stationen, aber nicht auf der Karte. Die Android-App 0.2.0 kennt diese Phase noch nicht.

---

## Phase 12: Film, Fahnen und Christkindlmärkte

**Ziel:** Eine Schlacht sieht aus wie ein Film auf einer alten Karte, beide Länder hängen zusammen, und der Auftritt hat Klang und Fahnen.

**Detailplan:** [Phase 12](superpowers/plans/2026-12-23-phase-12-film-und-fahnen.md)

- [x] Der Boden der Spiel-Karte ist auch in Firefox zu sehen
- [x] 3D-Modelle überarbeitet, Wegweiser kleiner
- [x] Schweiz und Österreich auf einer Karte, das Land wechselt beim Verschieben von selbst
- [x] Schlachten im Vollbild als Film: alte Karte, Truppen im Massstab, Stellungen, Legende, Untertitel und Klang
- [x] Truppenstärken mit Quelle, Unbekanntes ist als unbekannt angeschrieben
- [x] Auftritt mit Fahnen, Klang und dem höchsten Berg, dazu Hymnen, soweit es freie Aufnahmen gibt
- [x] Alte Karten für Österreich
- [x] Christkindlmärkte in beiden Ländern, nur in der Adventszeit
- [x] Kompakte Seitenleiste im Kanton und im Bundesland

**Fertig, wenn:** du «Wien 1683» im Vollbild ansiehst, danach auf der Karte in die Schweiz fährst und Maply das Land selbst wechselt.

**Grenzen:** Die Truppenstärken sind gerundet, die Aufstellungen aus Beschreibungen gezeichnet. Fahnen und Hymnen kommen von Wikimedia Commons und brauchen Internet. Freie Aufnahmen fanden sich nur für einen Teil der Kantone und Bundesländer. Eine alte Karte in guter Auflösung für ganz Österreich gibt es nicht frei. Die Daten der Märkte gelten für die Saison 2026 und müssen jeden Herbst nachgeführt werden (`web/public/daten/advent.json` und `web/public/daten/at/advent.json`). Die Android-App 0.2.0 kennt diese Phase noch nicht.

---

## Phase 13: Liechtenstein und Lost Places

**Ziel:** Liechtenstein gehört dazu, Bilder laden, und man findet auch Kirchen, Staatsbauten und verlassene Orte.

**Detailplan:** [Phase 13](superpowers/plans/2026-12-23-phase-13-liechtenstein-und-lost-places.md)

- [x] Liechtenstein mit Orten, 46 Wanderungen, Grenze, Auftritt, Fahne und Hymne
- [x] Das Bild steht schon in den Ortsdaten, die App muss es nicht mehr suchen
- [x] Ohne freies Foto zeigt Maply das amtliche Luftbild
- [x] Kirchen und Klöster, Parlamente, Regierungsgebäude, Rathäuser, Gerichte und Nationalbanken in allen drei Ländern
- [x] Lost Places mit Hinweis, ob man hinein darf
- [x] Alle Orte aus der gewünschten Liste, neu dazu die Festung Hohentwiel und das Grand Hôtel Locarno

**Fertig, wenn:** du bei Liechtenstein den Auftritt siehst, das Bundeshaus mit Bild findest und das Grand Hôtel Locarno unter Lost Places steht.

**Grenzen:** Fotos von Google Maps gehen nicht: Dafür bräuchte es einen Schlüssel mit hinterlegter Zahlung, der im Browser für alle sichtbar wäre, und speichern darf man die Bilder nicht. Kirchen erscheinen nur mit einem Eintrag in Wikidata. Bei Lost Places aus OpenStreetMap ist oft nicht bekannt, ob man hinein darf. Was von Hand dazukam, steht in `crates/data/hand.json` und muss ab und zu geprüft werden. Die Android-App 0.2.0 kennt diese Phase noch nicht.

---

## Phase 14: Kartenpunkte

**Ziel:** Orte auf der Karte so gut erkennen wie bei Google Maps.

- [x] Farbige Nadeln mit Schatten, der Name steht in der Farbe der Art daneben
- [x] Statt Kreisen mit Zahlen erscheinen zuerst die bekanntesten Orte, die nächsten sind schon als kleine Punkte da (`web/src/punkte.ts`)
- [x] Der gewählte Ort hat eine grössere Nadel
- [x] Das Schwarz der Landeskarte ist etwas heller, damit Nadeln und Namen vorn stehen

**Fertig, wenn:** du im Diemtigtal Hütten, Kapellen und Skigebiete auf einen Blick siehst und ihren Namen liest, ohne sie anzutippen.

**Grenzen:** Was am Rand des Zooms noch keinen Platz hat, erscheint erst beim Näherkommen. Wie viele Orte an einer Stelle liegen, steht nicht mehr als Zahl da.

---

## Phase 15: Navigation und Wanderansicht

**Ziel:** Sich ohne Suchen zurechtfinden, und bei einer Wanderung nur das sehen, was dazugehört.

- [x] Das Gebiet hat einen einzigen Platz: der Knopf neben dem Titel öffnet Land, Umkreis und Kanton in einem Fenster (`web/src/Kantonswahl.tsx`)
- [x] Was die Karte zeigt, hat einen einzigen Platz: «Auf der Karte» mit Orten, Militär, Kartenbild und Ebenen (`web/src/Kartenmenue.tsx`)
- [x] «Meine» heisst «Gespeichert» und enthält Merkliste, Touren und besuchte Orte. «Planen» ist nur noch zum Planen da.
- [x] Ist etwas offen, machen Suche und Reiter Platz, «Zurück» steht zuoberst
- [x] Eine offene Wanderung blendet alles andere aus, umschaltbar mit «Nur dieser Weg». Start und Ziel sind angeschrieben.
- [x] Die Wanderung zeigt sechs Kennzahlen, darunter Überblick, Am Weg, Wetter und Anreise. Bei «Am Weg» stehen die Orte mit Bild da und auf der Karte.
- [x] Schlachten und Hymnen sind leiser, mit Regler für die Lautstärke (`web/src/klang.ts`)
- [x] Halte einer Ausflugsidee sind Nadeln mit Nummer und Namen statt grüner Kreise, die wie eine Anzahl aussahen
- [x] Berner Kantonalbank am Bundesplatz als Staatsbank (`crates/data/hand.json`)

**Fertig, wenn:** du in Wien den Stadtwanderweg 4a antippst und nur diesen Weg siehst, daneben Länge, Aufstieg und Anreise, ohne zu scrollen oder ein Menü zu suchen.

**Grenzen:** Das Video «So geht’s» zeigt noch das alte Menü. Am Handy stellst du die Lautstärke im Film mit den Tasten des Geräts ein, dort gibt es nur den Knopf für stumm.

## Phase 16: Festungen, Figuren und Klang

**Ziel:** Verteidigungsanlagen mit ihrer Geschichte finden, und Schlachten und Auftritte, die gut aussehen und gut klingen.

- [x] 6774 Kampf- und Führungsbauten aus dem Inventar von armasuisse (Stand Mai 2023), 6117 davon mit Baugeschichte (`crates/data/src/anlagen.rs`). Was OpenStreetMap schon kennt, wird verbunden statt doppelt gezeigt.
- [x] Blatt beim Ort mit Beschreibung, Bauherr, Werkstoff, Bedeutung, Zeitstrahl und Erklärung der Abkürzungen (`web/src/Anlagenblatt.tsx`). Es lädt erst beim Öffnen, eine Datei pro Kanton.
- [x] Verkaufte und zurückgebaute Anlagen sind angeschrieben
- [x] 23 neue Modelle für die Spiel-Karte mit weichen Schatten in den Ecken (`blender/build_models.py`)
- [x] Zehn Zinnfiguren für die Schlachten, das Fussvolk passt zu Zeit und Seite (`web/src/figuren.ts`). Wessen Stärke unbekannt ist, steht unbemalt da.
- [x] Eigener Synthesizer in Rust für alle Klänge: Hackbrett mit eigener Tonart je Kanton, Trommeln, Glocke, ferne Geschütze (`crates/core/src/klang.rs`)
- [x] Fahnen hängen ruhig, der Titel im Auftritt misst seine Breite und hat immer Platz

**Fertig, wenn:** du beim Fort Gütsch ob Andermatt nachlesen kannst, wann seine Panzertürme geplant wurden, und dir die neuen Klänge gefallen.

**Neu einlesen:** Die PDF aus `crates/data/anlagen.txt` laden, jedes mit `pdftotext -layout -enc UTF-8` in `<KANTON>.txt` umwandeln und `maply-data <daten> anlagen <Ordner>` aufrufen. Der Montagslauf verbindet sie danach von selbst mit den neuen Orten.

**Grenzen:** Die Texte stehen in der Sprache des Inventars, im Tessin also italienisch und in der Romandie französisch. 63 Blätter haben keine Koordinaten und fehlen auf der Karte. Gilt ein Blatt für mehrere gleiche Unterstände, steht nur der erste auf der Karte.

---

## Phase 17: Schlachten und Browser

**Ziel:** Vom Denkmal mit einem Klick mitten in die Schlacht, und Maply läuft überall gleich gut.

- [x] Sieben neue Verläufe: Morgarten 1315, Laupen 1339, Sempach 1386, Näfels 1388, St. Jakob an der Birs 1444, Grandson 1476 und Dornach 1499
- [x] 163 Denkmäler und Schlachtorte sind mit ihrer Schlacht verbunden (`web/src/verlaeufe.json`). Der Knopf steht zuoberst beim Ort.
- [x] Alle 17 Schlachten neu gezeichnet: Banner, tiefe Vierecke mit Spiess und Halbarte, lange Linien mit Gewehren, Staub, Gefallene, eine Kamera, die zum Gefecht heranfährt (`web/src/schlachtfeld.ts`)
- [x] Neue Figuren: Ritter und Bogenschütze (`blender/build_models.py`), Banner von Hand gezeichnet (`web/src/banner.ts`)
- [x] Truppen stehen nicht mehr ineinander, und Schilder verdecken einander nicht
- [x] GitHub klickt jeden Stand in Chrome, Edge, Brave und Firefox durch (`web/tests/browser.mjs`), alle zehn Prüfungen sind gut
- [ ] Neue Schlachten in Safari prüfen. Der Stand von Phase 16 lief dort fehlerfrei. Seither scheitern die Macs von GitHub, bevor Maply geladen ist: Safari startet nicht oder zeichnet nicht einmal eine leere Seite (zuletzt am 1. Januar 2027).
- [ ] iPhone prüfen, es braucht ein echtes Gerät. Im Simulator auf GitHub startet Maply mit iOS 18 und iOS 26 und ist offline bereit. Danach stürzt dort der Grafikdienst des Simulators ab (`SimMetalHost`, 18 Absturzberichte am 2. Januar 2027, alle mit dieser Ursache), und Safari verliert das Fenster.

**Fertig, wenn:** du beim Denkmal auf dem Bramberg die Schlacht bei Laupen startest und der Browser-Test überall grün ist.

**Grenzen:** Von den alten Schlachten sind die Heeresstärken oft umstritten. Der Text neben der Legende sagt, welche Zahl woher kommt.

---

## Phase 18: Ausflüge

**Ziel:** Maply sagt dir, was du morgen machen kannst, und du schickst es deinen Leuten.

- [x] 33 Festungen und Bunker, die man besichtigen kann, mit Öffnungstagen, nächstem Termin und Link zum Betreiber (`web/src/festungen.json`, von Hand gesammelt)
- [x] Beim Ort stehen die Wanderungen, die daran vorbeiführen
- [x] «Was passt morgen?»: ein Vorschlag nach Wetter, Tageslicht, Schnee und Verbindung ab dem eigenen Startort (`web/src/passt.ts`, die Wertung des Wetters rechnet Rust)
- [x] Runde ab Bahnhof: Maply legt einen Kreis, rückt ihn auf amtliche Wanderwege und verwirft Runden mit viel doppeltem Weg (`web/src/runde.ts`)
- [x] Touren per Link teilen: Der ganze Weg steckt im Link, es braucht weder Konto noch Server. Beim Öffnen wird jedes Feld geprüft (`web/src/teilen.ts`).
- [x] Vier neue Verläufe: Vögelinsegg 1403, Stoss 1405, Marignano 1515 und Gubel 1531, mit den Bannern von Appenzell und St. Gallen
- [x] Die Suche findet Schlachten auch, wenn die Ebene «Geschichte und Militär» aus ist
- [x] Verliert der Browser die Grafik, baut sich die Karte am selben Ort neu auf. Vorher wurde beim nächsten Klick die ganze Seite weiss (gefunden im Safari-Test).
- [x] «So geht’s» und «Neu» stehen am Handy unten links. Auf kurzen Bildschirmen verdeckten sie den Standort-Knopf (gefunden im iPhone-Test).
- [x] Am PC in Chrome und Firefox geprüft, in Handygrösse in Chrome

**Fertig, wenn:** du am Vorabend einen Vorschlag bekommst, der am nächsten Tag wirklich aufgeht.

**Grenzen:** Die Öffnungstage der Festungen ändern sich, die Liste braucht jeden Frühling einen Blick. Die Wegsuche läuft über einen Gratis-Dienst mit höchstens einer Anfrage pro Sekunde, eine Runde braucht darum ein paar Sekunden. In Österreich gibt es keine amtliche Karte der Wanderwege, dort hält sich die Runde an bekannte Routen. Zu Marignano führt keine Wanderung, das Schlachtfeld liegt bei Mailand.

---

## Bewusst später

- Weitere Sprachen neben Deutsch
- Aktuelle Veranstaltungen am Weg

## Offene Punkte

| Frage | Nötig für |
|---|---|
| Verträgt [Mapterhorn](https://mapterhorn.com/data-access) viele Besucher? Die Seite nennt keine Grenzen und keine Garantie. Fällt das Gelände aus, bleibt die Spiel-Karte flach. | sobald viele Leute Maply nutzen |
| [Transitous](https://transitous.org/api/) bittet ab 720 Verbindungsanfragen pro Tag um Rücksprache und will wissen, welche App fragt. Im Browser genügt dafür die Adresse der Seite, in der Android-App fehlt die Angabe noch. | sobald viele Leute Maply in Österreich nutzen |
| Reichen höchstens 1000 Kacheln pro Tour als faire Nutzung? Der Bund nennt [keine Zahl](https://www.geo.admin.ch/en/general-terms-of-use-fsdi). | sobald viele Leute Maply nutzen |
