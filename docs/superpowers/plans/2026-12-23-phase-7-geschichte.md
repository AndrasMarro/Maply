# Phase 7: Geschichte animiert

**Ziel:** Schlachten und Feldzüge laufen auf der Karte ab, mit Text und Quelle zu jedem Schritt.

**Vorgabe:** [Umsetzungsphasen](../../PHASEN.md#phase-7-geschichte-animiert)

## Entscheide

- **Von Hand recherchiert, in eigenen Worten:** Pro Verlauf eine JSON-Datei. Sie lädt erst, wenn man den Verlauf öffnet.
- **Echte Wege, wo es sie gibt:** Suworow und Napoleon laufen auf den Linien der ViaSuworow und der ViaFrancigena. Alles andere sind von Hand gesetzte Punkte und gilt als ungefähr.
- **Ungefähres sieht man:** gestrichelte Linie und der Hinweis «ungefähr» beim Schritt. Widersprechen sich Quellen, steht das im Text.
- **Dieselbe Karte, kein neues Paket:** Der Verlauf legt nur eigene Linien und Marken darüber und räumt sie beim Schliessen weg. Er läuft auch auf der Spiel-Karte.
- **Militär bleibt Zusatz:** Die Liste steht in der zugeklappten Gruppe «Geschichte und Militär».
- **Weniger Bewegung:** Wer das im Gerät eingestellt hat, springt von Schritt zu Schritt statt zuzuschauen.

## Daten

`web/src/verlaeufe.json` ist das Verzeichnis und kommt beim Start mit: `id`, `titel`, `jahr`, `ort` und die Kennungen der Schlachtorte, die auf den Verlauf zeigen.

`web/src/verlaeufe/<id>.json` lädt erst beim Öffnen:

| Feld | Inhalt |
|---|---|
| `einleitung`, `ausgang` | Text in eigenen Worten |
| `seiten` | zwei Namen, die erste Seite ist rot, die zweite blau |
| `quellen` | Kürzel zu `name` und `url` |
| `einheiten` | Kürzel zu `name`, `seite` (0 oder 1), `staerke` (Text, darf fehlen), `reiter` (erlaubt höheres Tempo) |
| `schritte[]` | `zeit` (lesbar), `von` und `bis` (Ortszeit, ISO), `titel`, `text`, `quellen[]` (Kürzel), `ungefaehr` (was nicht gesichert ist), `wanderung` (Id, darf fehlen) |
| `schritte[].wege` | pro Einheit eine Folge aus Punkten (Länge, Breite) und Stücken von Wanderungen: `{ wanderung, teil: [von, bis] }`, `[1, 0]` heisst rückwärts |
| `schritte[].kaempfe[]` | `name`, `punkt` |

## Verläufe

1. Suworow 1799, Airolo bis Ilanz
2. Murten 1476
3. Napoleon über den Grossen St. Bernhard 1800
4. Zweite Schlacht bei Zürich 1799
5. Grauholz und Neuenegg 1798

## Aufgaben

- [x] `crates/data/src/verlaeufe.rs`: Test, der alle Dateien liest (siehe Prüfung)
- [x] Fünf JSON-Dateien, zuerst Suworow und Murten
- [x] `web/src/verlauf.ts`: `starteVerlauf(karte, verlauf, routen)` mit `zeige(stand)` und `beende()`, dazu `linie.ts` für Teilwege
- [x] `web/src/Verlaufsseite.tsx`: zurück, abspielen und anhalten, weiter, Zeitleiste, Text, Quellen, Legende, Knopf zur Wanderung
- [x] Einstieg über die Liste unter «Geschichte und Militär» und über die Karte des Schlachtorts
- [x] Deutsche Namen für fremdsprachige Schlachten in `quellen.rs` und `militaer.json`
- [x] README, Phasen

## Offen

- **Verteidigungsanlagen:** Die Baugeschichte aus dem armasuisse-Inventar bleibt draussen, solange die Nutzung nicht geklärt ist. Maply verlinkt sie nur.

## Prüfung

Der Rust-Test verlangt für jeden Verlauf:

- Schritte in zeitlicher Folge, `bis` nach `von`, der Tag aus `von` steht in `zeit`
- jeder Schritt hat Text und mindestens eine Quelle mit https
- Punkte liegen in der Schweiz oder knapp daneben
- jede Einheit beginnt dort, wo sie im letzten Schritt aufgehört hat
- Marschtempo höchstens 8 km/h, für Reiter und Flucht höchstens 20 km/h
- Schritte mit eigenen Punkten sind als ungefähr markiert
- jede genannte Wanderung gibt es in `wanderungen.json`

Im Browser:

- Suworow von Airolo bis Ilanz durchlaufen lassen, dann einzelne Schritte und die Zeitleiste
- Schliessen: Karte danach unverändert, keine Fehler
- PC, 375 × 812, hell und dunkel, weniger Bewegung, Spiel-Karte
- Datei lädt nicht: klare Meldung statt leerer Seite
- Startdateien höchstens wenige KB grösser, Verläufe laden erst beim Öffnen
