# Phase 12: Film, Fahnen und Christkindlmärkte

**Ziel:** Schlachten als Film auf einer alten Karte, eine gemeinsame Karte für beide Länder, Auftritt mit Fahnen und Klang, Märkte im Advent.

**Vorgaben:** keine neuen Pakete, Militär bleibt beim ersten Besuch aus, jede Quelle steht dabei, keine Geheimnisse im Browser.

## Entscheide

- [x] **Boden der Spiel-Karte:** Firefox multipliziert die Deckkraft bei `createImageBitmap(ImageData)` nicht ein, der Boden wurde weiss. Lösung: `premultiplyAlpha: "premultiply"`. Seither gehört Firefox zu jeder Prüfung.
- [x] **Eine Karte:** Die Karten von Österreich werden an der Grenze zugeschnitten (`zuschnitt.ts`) und liegen über jenen der Schweiz. Das Land folgt der Kartenmitte.
- [x] **Film:** `Kino.tsx` zeigt den Verlauf im Vollbild. `schlachtfeld.ts` zeichnet Truppen, Pfeile, Mauern und Rauch auf eine Fläche über der Karte, `schlachtkarte.ts` legt die alte Karte darunter. Die Angaben stehen in `web/src/verlaeufe/*.json`, der Test in `crates/data/src/verlaeufe.rs` prüft sie.
- [x] **Klang:** Trommel, Signal und Gefecht entstehen im Browser (`klang.ts`), es gibt keine Tondateien im Repo. Aus und ein mit einem Knopf, die Wahl bleibt gespeichert.
- [x] **Fahnen und Hymnen:** direkt von Wikimedia Commons (`symbole.ts`), nur freie Aufnahmen. Ohne Aufnahme bleibt die Landeshymne.
- [x] **Alte Karten:** Kataster der Steiermark, Luftbilder von Wien und eine Übersicht aus Meyers Atlas (`ebenen.ts`). Sie lassen sich nicht für unterwegs speichern, weil sie von kleinen Diensten kommen. Die alten Karten von Tirol fehlen, ihre Lizenz ist nicht geklärt.
- [x] **Christkindlmärkte:** von Hand gepflegte Liste (`daten/advent.json`), sichtbar vom 25. Oktober bis 10. Januar (`advent.ts`). Das Datenprogramm überschreibt sie nicht.
- [x] **Seitenleiste:** Mit Kanton eine Zeile Kopf und vier Teile: Höhepunkte, Ideen, Karte, Geschichte.

## Jeden Herbst

Die Daten der Märkte in den beiden Dateien `advent.json` nachführen. Alte Daten sind in der App als solche angeschrieben.
