# Phase 4 «Konto»: Detailplan

**Ziel:** Touren, besuchte Orte und Merkliste sind auf PC und Handy gleich. Ohne Konto läuft Maply weiter wie bisher.

**Aufbau:** Alles liegt weiterhin zuerst auf dem Gerät. Eine einzige Tabelle in Supabase hält dieselben Einträge pro Konto, `abgleich.ts` gleicht beide ab. Das Supabase-Projekt richtet der Besitzer später ein. Bis dahin bleibt der Bereich «Konto» in der App unsichtbar.

**Grundlage:** [Phasenübersicht](../../PHASEN.md), Phase 4, und der Auftrag vom 23.12.2026: SQL vorbereiten, passendes Login wählen.

## Entscheide

| Thema | Entscheid | Grund |
|---|---|---|
| Login | Google, dazu GitHub | Kein Passwort bei Maply. Google haben die meisten, GitHub ist in zwei Minuten eingerichtet und gut zum Testen |
| E-Mail und Passwort | vorerst nicht | Supabase verschickt ohne eigenen Mailserver nur an Teammitglieder. Bestätigung und «Passwort vergessen» gingen für alle anderen nicht |
| Tabelle | eine, `eintraege`, mit `art`, `id` und `wert` als JSON | Alle drei Listen haben auf dem Gerät schon dieselbe Form |
| Konflikt | Die spätere Änderung gewinnt, geprüft in der Datenbank | Ein Eintrag wird selten auf zwei Geräten zugleich geändert |
| Löschen | Eintrag bleibt leer stehen | Sonst brächte ein anderes Gerät ihn zurück |
| Zugangsdaten | GitHub-Variablen beim Bauen | Beide Werte sind öffentlich, der Schutz liegt in den Zugriffsregeln |
| Bibliothek | `@supabase/supabase-js`, erst bei Bedarf geladen | Login von Hand zu bauen wäre riskant. Wer kein Konto nutzt, lädt sie nicht |

## Aufgaben

1. **SQL** in `supabase/migrations/`: Tabelle, Rechte, Zugriffsregeln, Grössen- und Mengengrenze, Funktion `konto_loeschen`.
2. **Test** in `supabase/tests/zugriff.sql`: zwei Konten, keines sieht oder ändert die Einträge des anderen, Gäste sehen nichts. Läuft im SQL-Editor und bei jeder Änderung auf GitHub und nimmt am Ende alles zurück.
3. **`speicher.ts`:** merkt sich, welche Einträge seit dem letzten Abgleich geändert wurden.
4. **`abgleich.ts`:** holen, dann schicken. Wer gewinnt, entscheidet `mische.ts`, mit Test. Auslöser: Anmeldung, Start, Änderung, wieder online, App wieder im Vordergrund.
5. **`konto.ts` und `Kontobereich.tsx`** im Reiter «Meine»: anmelden, Stand, abmelden, Konto löschen, alle Daten herunterladen.
6. **Datenschutzseite**, weil Google einen Link darauf verlangt.
7. **Anleitung** `docs/SUPABASE.md` zum Einrichten.

## Darauf achten

- Ein anderes Konto meldet sich auf demselben Gerät an: nichts ungefragt vermischen.
- Änderung während des Abgleichs: Sie darf nicht verloren gehen.
- Ein einzelner unlesbarer Eintrag darf den Rest nicht blockieren.
- Das Gratis-Projekt pausiert: Die App läuft weiter und sagt, dass der Abgleich wartet.
- Mehr als 1000 Einträge: Supabase liefert höchstens so viele auf einmal.
