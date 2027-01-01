# Konto mit Supabase einrichten

Ohne diese Schritte läuft Maply normal, nur ohne Konto. Mit ihnen erscheint im Reiter «Gespeichert» die Anmeldung, und Touren, Merkliste und besuchte Orte sind auf allen Geräten gleich.

Reihenfolge: Projekt, SQL, GitHub-Login, Adressen, Werte bei GitHub. Danach lässt sich alles testen. Google kommt zum Schluss dazu.

## 1. Projekt anlegen

1. Auf [supabase.com](https://supabase.com/dashboard) ein neues Projekt anlegen, Region **Zürich (eu-central-2)** oder **Frankfurt (eu-central-1)**.
2. Das Datenbank-Passwort im Passwortmanager ablegen. Maply braucht es nicht, es gehört nie ins Repo.

## 2. SQL ausführen

1. Im Projekt **SQL Editor** öffnen, den ganzen Inhalt von [`20261223000000_eintraege.sql`](../supabase/migrations/20261223000000_eintraege.sql) einfügen und einmal ausführen.
2. Danach den ganzen Inhalt von [`zugriff.sql`](../supabase/tests/zugriff.sql) ausführen. Der Test legt zwei erfundene Konten an, prüft, dass keines an die Einträge des anderen kommt, und nimmt alles zurück. Am Schluss muss **Alles in Ordnung** stehen.

`umgebung.sql` gehört nicht in den SQL Editor. Es ist nur für Tests ausserhalb von Supabase.

## 3. Login einschalten

Die Rückkehradresse ist bei beiden Anbietern dieselbe. Sie steht in Supabase unter **Authentication → Sign In / Providers** beim jeweiligen Anbieter:

```text
https://<projekt-id>.supabase.co/auth/v1/callback
```

### GitHub

1. Auf GitHub unter [Settings → Developer settings → OAuth Apps](https://github.com/settings/developers) eine neue App anlegen.
2. **Homepage URL:** `https://andrasmarro.github.io/Maply/`, **Authorization callback URL:** die Rückkehradresse von oben.
3. **Client ID** und ein neues **Client Secret** in Supabase beim Anbieter GitHub eintragen und ihn einschalten.

### Google

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt anlegen und die [Google Auth Platform](https://console.cloud.google.com/auth/overview) öffnen.
2. **Branding:** Name «Maply», Startseite `https://andrasmarro.github.io/Maply/`, Datenschutz `https://andrasmarro.github.io/Maply/datenschutz.html`.
3. **Audience:** «External». Im Status «Testing» kommen nur eingetragene Testpersonen hinein, für alle anderen später auf **Publish app** drücken.
4. **Data Access:** nur `openid`, `userinfo.email` und `userinfo.profile`. Mehr braucht Maply nicht, und mehr würde eine Prüfung durch Google auslösen.
5. **Clients:** neuer Client vom Typ «Web application». **Authorized JavaScript origins:** `https://andrasmarro.github.io`, **Authorized redirect URIs:** die Rückkehradresse von oben.
6. Client ID und Client Secret in Supabase beim Anbieter Google eintragen und ihn einschalten.

Google zeigt beim Anmelden `<projekt-id>.supabase.co` statt «Maply», bis der Name bei Google geprüft ist.

### E-Mail ausschalten

Den Anbieter **Email** in Supabase ausschalten. Maply bietet ihn nicht an, und offen könnte man sich an der App vorbei damit registrieren.

## 4. Adressen erlauben

Unter **Authentication → URL Configuration**:

| Feld | Wert |
|---|---|
| Site URL | `https://andrasmarro.github.io/Maply/` |
| Redirect URLs | `https://andrasmarro.github.io/Maply/` |
| Redirect URLs, nur zum Entwickeln | `http://localhost:5173/Maply/` |

Gross- und Kleinschreibung und der Schrägstrich am Ende zählen.

## 5. Zwei Werte bei GitHub hinterlegen

Im Maply-Repo unter **Settings → Secrets and variables → Actions → Variables** (nicht «Secrets») anlegen:

| Name | Wert |
|---|---|
| `VITE_SUPABASE_URL` | `https://<projekt-id>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | der **Publishable key**, beginnt mit `sb_publishable_` |

Danach unter **Actions** den letzten Lauf auf `main` neu starten. Beide Werte stehen lesbar in der Seite, das ist so vorgesehen: Den Schutz geben die Zugriffsregeln aus dem SQL. Ein Schlüssel mit `sb_secret_` gehört nie hierher, der Bau bricht dann ab.

Zum Entwickeln dieselben zwei Zeilen in `web/.env.local` schreiben. Git ignoriert diese Datei.

## 6. Ausprobieren

1. Am PC anmelden und eine Tour planen.
2. Am Handy mit demselben Konto anmelden: Die Tour muss unter «Planen» stehen.
3. Am Handy den Flugmodus einschalten, etwas auf die Merkliste setzen, Flugmodus wieder aus: Der Eintrag erscheint am PC, sobald du dort zu Maply wechselst.

## Gut zu wissen

- **Pause:** Der Gratis-Plan hält ein Projekt an, wenn es eine Woche lang kaum genutzt wird. Supabase warnt vorher per E-Mail, und im Dashboard lässt es sich bis zu einem Jahr lang wieder starten. Maply läuft so lange auf dem Gerät weiter und gleicht danach ab.
- **Gleicher Eintrag auf zwei Geräten geändert:** Die spätere Änderung gewinnt, nach der Uhr des jeweiligen Geräts.
- **Grenzen:** 10'000 Einträge pro Konto und 500 kB pro Eintrag.
- **Google und GitHub:** Haben beide dieselbe bestätigte E-Mail-Adresse, führt Supabase sie als ein Konto.
