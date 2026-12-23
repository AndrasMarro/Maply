# Phase 11: Wien und Schlachten

**Ziel:** Österreich bekommt eigene Schlachten zum Abspielen, alle Verläufe wirken lebendiger, und Wien zeigt U-Bahn, S-Bahn, Strassenbahn und seine Denkmäler aus den offenen Daten der Stadt.

**Aufbau:** Die Verläufe bleiben JSON-Dateien, die `verlauf.ts` abspielt und ein Rust-Test prüft. Die Wiener Daten holt das Rust-Datenprogramm und schreibt sie als kleine Dateien nach `web/public/daten/at/`. Neue Pakete gibt es keine.

## Vorgaben

- Texte in eigenen Worten, Schweizer Schreibweise, jede Angabe mit Quelle. Was geschätzt ist, trägt `ungefaehr`.
- Militär bleibt ein Extra und ist beim ersten Besuch aus.
- Bewegung nur unter `prefers-reduced-motion: no-preference`.
- Nachweis «Datenquelle: Stadt Wien – data.wien.gv.at» (CC BY 4.0) auf der Karte, beim Ort und im README.
- Bezirksgrenzen, Buslinien und Dürnkrut 1278 sind nicht Teil dieser Phase.

## Aufgabe 1: Fünf Verläufe für Österreich

**Dateien:** `web/src/verlaeufe.json`, `web/src/verlaeufe/{wien-1683,aspern-1809,wagram-1809,bergisel-1809,duernstein-1805}.json`, `crates/data/src/verlaeufe.rs`, `web/src/App.tsx`

- [ ] Verzeichnis bekommt `land: "ch" | "at"`, jedes Land zeigt seine eigene Liste.
- [ ] Der Rust-Test prüft beide Länder: Grenzen, Wanderungen und Schlachtorte aus dem passenden Ordner.
- [ ] Jeder Verlauf hat mindestens einen Knopf «Hier wandern», ausser es gibt nachweislich keine passende Tour.
- [ ] `cargo test -p maply-data verlaeufe` ist grün.

## Aufgabe 2: Lebendigere Animation für beide Länder

**Dateien:** `web/src/verlauf.ts`, `web/src/linie.ts`, `web/src/Verlaufsseite.tsx`, `web/src/style.css`, `web/tests/linie.test.mjs`

- [ ] Truppen als Zeichen in der Farbe ihrer Seite: Fahne, Reiter, Geschütz, Festung, Schiff.
- [ ] Von Hand gesetzte Wege werden geglättet (`glaette(punkte)` mit Test: Anfang und Ende bleiben gleich).
- [ ] Pfeilspitzen zeigen, wohin ein Zug geht.
- [ ] Gefechte blitzen auf, wenn die Truppen aufeinandertreffen, statt dauernd stillzustehen.
- [ ] Neue Felder: `takt` (wer wann losgeht) und `geschlagen` (wer weicht).
- [ ] Auftritt vor dem Start mit beiden Seiten, Ergebnis am Schluss.
- [ ] Während eines Verlaufs ist auch das Ausland sichtbar (Grosser St. Bernhard).

## Aufgabe 3: Wien

**Dateien:** `crates/data/src/wien.rs`, `crates/data/src/main.rs`, `web/public/daten/at/netz.json`, `web/src/{ebenen,Karte,auswahl,orte,Ortskarte,App}.ts(x)`, neue Haltestellenkarte

- [ ] `netz.json`: Linien (vereinfacht) und Haltestellen (je Name einmal) aus `OEFFLINIENOGD` und `OEFFHALTESTOGD`.
- [ ] Denkmäler, Gedenktafeln, Brunnen und Grabmäler mit Inschrift aus `KUNSTWERKOGD`. Was schon aus OpenStreetMap da ist, wird ergänzt statt verdoppelt.
- [ ] Ebenen «U-Bahn» (in Österreich von Anfang an sichtbar) und «S-Bahn und Strassenbahn».
- [ ] Tipp auf eine Station: Linien, Sehenswürdigkeiten in der Nähe, Anreise.
- [ ] Ein Test in Rust für Vereinfachung, Zusammenführen und Namen, dazu Mindestmengen beim Schreiben.

## Aufgabe 4: Prüfen und nachführen

- [ ] fmt, clippy, alle Tests, Typprüfung, Build.
- [ ] Alle zehn Verläufe am PC und in Handygrösse abspielen, Wien mit U-Bahn und einer Station öffnen, beides ohne Fehler in der Konsole.
- [ ] README, `docs/PHASEN.md`, Changelog, lokaler Commit.

## Worauf besonders zu achten ist

- Gespeicherte Auswahl von früher: Die U-Bahn soll einmal eingeschaltet werden, danach zählt, was man selbst wählt.
- Landwechsel: Die Ebenen des anderen Landes dürfen nicht verloren gehen.
- Zurückspringen in der Zeitleiste: Geschlagene Truppen stehen wieder, Gefechte blitzen nicht falsch.
- Reduzierte Bewegung: Alles ist auch ohne Animation verständlich.
- Dienst der Stadt nicht erreichbar: Das Datenprogramm bricht ab und lässt die alten Dateien stehen.
