# Phase 8: Handy-App

**Ziel:** Die Aufnahme läuft auch bei gesperrtem Bildschirm.

**Vorgabe:** [Umsetzungsphasen](../../PHASEN.md#phase-8-handy-app)

## Entscheide

- **Android zuerst:** Das Handy für die Touren ist ein Android. Das iPhone folgt, wenn es einen Mac zum Bauen gibt.
- **Dieselbe Oberfläche:** Tauri verpackt die Webseite. Was nur die App kann, steht in einer einzigen Datei (`web/src/geraet.ts`). Im Browser ändert sich nichts.
- **Übliche Ablage:** Die App liegt unter `web/src-tauri` und gehört nicht zum Rust-Workspace, sonst bräuchten die bisherigen Tests die Bibliotheken von Tauri.
- **Eigener Dienst für GPS:** Ein Vordergrunddienst in einem eigenen Prozess schreibt jeden Punkt sofort in eine Datei. Er läuft weiter, wenn der Bildschirm gesperrt, die App weggewischt oder die Oberfläche abgestürzt ist. Die Oberfläche liest nur mit.
- **Ohne Google-Dienste:** GPS kommt direkt von Android. Das geht auch auf Geräten ohne Play Store.
- **Sparsam mit Rechten:** genauer Standort nur während der Nutzung, dazu die Mitteilung für die laufende Aufnahme. «Standort immer erlauben» braucht es nicht, weil die Aufnahme bei offener App beginnt.
- **Ab Android 8:** Ältere Versionen kennen die nötigen Mitteilungen nicht.
- **Keine Sicherung bei Google:** Die Touren bleiben auf dem Gerät, so wie es die Datenschutzseite sagt.

## Unterschiede zur Webseite

| Thema | Webseite | App |
|---|---|---|
| GPS-Punkte | Browser, in IndexedDB | Dienst, in einer Datei |
| Karten ohne Empfang | Service Worker | eigenes Protokoll in MapLibre, gleicher Speicher |
| GPX exportieren | Download | Teilen-Menü von Android |
| Links nach aussen | neuer Tab | Browser des Handys |
| Zurück-Taste | verlässt die Seite | schliesst zuerst, was offen ist |
| Konto | sobald Supabase eingerichtet ist | noch nicht, [Google verbietet](https://developers.googleblog.com/2021/06/upcoming-security-changes-to-googles-oauth-2.0-authorization-endpoint.html) die Anmeldung in eingebetteten Ansichten |

## Befehle des Plugins `geraet`

| Befehl | Eingabe | Ausgabe |
|---|---|---|
| `starte` | `beginn` (ms) | nichts, Fehler `erlaubnis` oder `aus` |
| `beende` | | |
| `punkte` | `ab` (Byte) | `text` mit Zeilen `zeit,lon,lat,genau,hoehe` |
| `leere` | | |
| `teile` | `name`, `art`, `inhalt` | |
| `oeffne` | `adresse` (nur http und https) | |

`starte` darf man beliebig oft rufen. Läuft der Dienst schon, passiert nichts.

## Aufgaben

- [x] Werkzeuge: Java 21, Android SDK mit NDK, Rust-Ziele
- [x] `web/src-tauri` mit Android-Projekt, Symbol und Rechten
- [x] Kotlin: Plugin `Geraet` und Dienst `Aufnahmedienst`
- [x] `web/src/geraet.ts` und Anbindung in Aufnahme, Kartenspeicher, Export, Links und Zurück-Taste
- [x] Texte in der App: Bildschirm darf aus sein
- [x] GitHub baut die App und testet sie im Emulator mit gesperrtem Bildschirm
- [x] App-Datei zum Installieren
- [x] README, Phasen

## Prüfung

Im Emulator auf GitHub:

- Aufnahme in der App starten, Bildschirm sperren, einen Weg vorgeben, entsperren
- keine Lücke über 10 Sekunden, Strecke stimmt auf 5 %
- App während der Aufnahme wegwischen und neu öffnen: Aufnahme läuft weiter, kein Punkt fehlt
- Beenden: Dienst und Mitteilung sind weg

Ergebnis vom 23. Dezember 2026: 104 Punkte in 3:40 Minuten, grösste Lücke 3,1 Sekunden. Davon war der Bildschirm rund
zweieinhalb Minuten aus, dazwischen wurde die Oberfläche abgeschossen und später die App weggewischt.

Am PC:

- Webseite unverändert: Tests, Typen, Build, Aufnahme im Browser

Auf dem echten Handy, das kann nur der Mensch damit:

- zwei Stunden wandern mit gesperrtem Bildschirm, danach Rückblick ohne Lücke
