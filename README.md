# Kinly

Kinly ist ein Familienplaner mit Vue 3, Pinia Colada und Bun. Auf dem VPS
ist ein gemeinsamer Google-Kalender die Quelle für alle Termine. Aufgaben,
Familienmitglieder, Pip-Nachrichten und Downloads speichert Bun mit Drizzle
und `bun:sqlite`. Das Farbschema bleibt auf dem jeweiligen Gerät.

## Lokal ausprobieren

Mit Bun 1.4.5 aus dem Projektverzeichnis starten.

```sh
bun install --frozen-lockfile
bun run parent --local --list
bun run parent --local 1 elternteil@example.com
bun run local
```

Beim ersten Start das Konto einmalig anlegen. Das Skript fragt das Passwort
verdeckt ab (12 bis 128 Zeichen). Für spätere Starts reicht `bun run local`.
[Kinly öffnen](http://localhost:3000) und mit dem Elternkonto anmelden.
Der lokale Testkalender funktioniert ohne Google. Die Daten bleiben unter
`.kinly/local` und werden nicht auf den VPS übertragen. Für Passkeys lokal
`localhost` verwenden. Der Testserver ist nur für diesen Rechner gedacht.

## Elternkonten und Kinder

Kinly verwendet Better Auth. Öffentliche Registrierung ist abgeschaltet.
Nur das Skript auf dem Server legt Konten an. `--list` zeigt die festen
Profilnummern und Rollen. Die ersten beiden Profile sind Eltern. Kinder
haben kein Login. Über „Meine Familie“ kann man Namen anpassen und Kinder
hinzufügen. Alle Profile lassen sich Terminen und Aufgaben zuweisen.
Kalender und Aufgaben werden von beiden Eltern gemeinsam verwaltet.

Unter „Einstellungen“ kann jedes Elternteil das Passwort ändern und
[Passkeys](https://better-auth.com/docs/plugins/passkey) registrieren. Die
Passkey-Anmeldung erfordert die Gerätebestätigung. Für die zusätzliche
Absicherung der Passwort-Anmeldung unter „Authenticator-App“ das Passwort
eingeben, den QR-Code scannen und den sechsstelligen
[Einmalcode](https://better-auth.com/docs/plugins/2fa) bestätigen. Die
angezeigten Backup-Codes sicher aufbewahren. Jeder gilt einmal.
Nur auf eigenen Geräten „Diesem Gerät 30 Tage vertrauen“ auswählen.

## Pip aktivieren

Für den Chat in der lokalen App oder auf dem VPS `ANTHROPIC_API_KEY` in
`.env.local` oder der Serverumgebung setzen und Bun neu starten. Den Schlüssel
nur auf dem Server speichern. Ohne Schlüssel bleiben Kalender und Aufgaben
nutzbar. Die Eingabe für Pip ist dann deaktiviert.

Pip verwendet Flue, Claude Haiku 5.5 und fünfminütiges Prompt-Caching.
Über `/pip` oder das Eingabefeld auf der Startseite kann man beispielsweise
„Was steht diese Woche an?“, „Verschiebe Schwimmen auf Freitag um 16 Uhr“
oder „Erstelle unseren Wochenplan als Word und PDF“ eingeben.

- Änderungen an Terminen und Aufgaben werden erst nach „Übernehmen“ ausgeführt.
  Bei einem Versionskonflikt oder unterbrochener Bestätigung den aktuellen Stand
  prüfen und gegebenenfalls einen neuen Vorschlag anfordern.
- Word, PDF und PowerPoint entstehen über die gehosteten Dokumentwerkzeuge
  von Anthropic. Einmalskripte laufen in der dortigen Ausführungsumgebung.
  Der Agent erhält keinen Shell-Zugang zum VPS.
- Jedes Elternkonto hat eigene Unterhaltungen, Vorschläge und Downloads.
  Im Chat oben die Unterhaltung auswählen oder über das Stiftsymbol eine
  neue beginnen. Ältere Nachrichten lassen sich in 50er-Blöcken nachladen.
  Die aktuelle Nachricht, bis zu sechs vorherige Gesprächsrunden desselben Chats
  und bei Bedarf Daten aus den Werkzeugen werden an Anthropic gesendet.
  Auch der lokale Modus verwendet bei aktiviertem Pip die kostenpflichtige API.
  Die App löscht die gespeicherten Gesprächsdaten und Dateien nicht automatisch.

Gesprächsdaten aus der Zeit vor den Konten bleiben zunächst unsichtbar.
Um den gesamten alten Chat samt verknüpften Dateien einmalig dem Elternkonto
mit Profilnummer 1 zuzuordnen, nach der Kontoerstellung
`bun run parent --local --import-chat 1` ausführen. Auf dem VPS `--local`
weglassen. Die Unterhaltung heißt „Bisheriger Chat“.

## Google Kalender auf dem VPS

1. Im eigenen Google-Konto einen [leeren Kalender anlegen](https://support.google.com/calendar/answer/37095?hl=de).
   Als Zeitzone `Europe/Berlin` wählen. In den Einstellungen unter
   „Kalender integrieren“ die Kalender-ID kopieren.
2. In Google Cloud die [Calendar API aktivieren](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com)
   und ein eigenes [Dienstkonto](https://developers.google.com/identity/protocols/oauth2/service-account) erstellen.
   Den JSON-Schlüssel außerhalb des Projekts auf dem VPS ablegen und nur
   für den Dienstbenutzer lesbar machen.
3. Nur diesen [Kalender für die E-Mail-Adresse des Dienstkontos freigeben](https://support.google.com/calendar/answer/37082?hl=de)
   und „Termine ändern“ erlauben. Kinly verwendet den Umfang `calendar.events`.
4. Die Variablen aus [.env.example](.env.example) auf dem Server setzen,
   z. B. in einer privaten `.env.local`. `BETTER_AUTH_URL` muss der öffentlichen
   HTTPS-Adresse ohne abschließenden Schrägstrich entsprechen, z. B.
   `https://kinly.example.com`. Bei der Einrichtung einmal pro Elternkonto
   die gewünschte Profilnummer und die eigene E-Mail-Adresse verwenden.

```sh
bun install --frozen-lockfile
bun run check
bun run parent --list
bun run parent 1 elternteil@example.com
bun run start
```

Bun lauscht auf `127.0.0.1:3000`. Einen HTTPS-Reverse-Proxy davorschalten,
der alle Pfade an Bun weiterleitet, `Host`, `Authorization` und Cookies
durchreicht und `X-Forwarded-For` mit der echten Client-IP überschreibt.
Bun verwendet diese IP zur Begrenzung der Anmeldeversuche. Die frühere
HTTP-Basic-Anmeldung entfällt. `dist` und `public` nicht direkt ausliefern,
da Bun auch den Zugriff auf Familienfotos prüft.

Im Serverbetrieb werden lokale Beispieltermine weder angezeigt noch hochgeladen.
Kinly liest Google direkt, aktualisiert offene Ansichten minütlich und lädt nach
jeder Änderung neu. Der Editor unterstützt ganztägige und zeitgebundene Termine.
Zum Verschieben Datum oder Uhrzeit ändern oder einen Termin ziehen. Kinly behält
die ID bei. Bei Serien bearbeitet man jeweils ein Vorkommen. Bei einem
Versionskonflikt den Termin erneut öffnen. Unter „Meine Familie“ die
Namen anpassen. Zuordnungen verwenden feste Plätze in der gemeinsamen Liste.

Für die Serverdaten `KINLY_DATA_DIR` auf ein privates persistentes Verzeichnis
außerhalb von `dist` setzen. Standard ist `.kinly` im Projektordner. Nur einen
Bun-Prozess pro Haushalt starten. Für eine Sicherung den Prozess anhalten und
das gesamte Unterverzeichnis `family` mit allen SQLite-Datenbanken und der
automatisch erzeugten Datei `auth.secret` sichern. Diese Datei wird für die
Authentifizierung und die Verschlüsselung der zweiten Faktoren benötigt. Die eigentlichen Google-Termine liegen bei Google.

Nach der Einrichtung einen Testtermin erstellen, in Google prüfen, in Kinly
verschieben und wieder löschen. Zum Prüfen der Gegenrichtung einen Google-Termin
ändern und die Kalenderseite neu laden. `bun run check` prüft die Anwendung
mit simulierten Google- und Claude-Antworten und baut das Frontend.

## Auf dem Smartphone installieren

Die HTTPS-Adresse von Kinly im Browser öffnen und als Elternteil anmelden.
Unter „Einstellungen → Kinly installieren“ erscheint der Installationsdialog
oder eine Anleitung für den Browser. Auf dem iPhone in Safari „Teilen“ und
„Zum Home-Bildschirm“ verwenden. Die installierte App startet auf der Startseite.
Für das Wanddisplay weiterhin den eigenen Link als Lesezeichen speichern.

Am Smartphone zeigt der Kalender eine Tagesliste mit Datumsleiste.
Die Punkte markieren Termine. „Woche“ zeigt alle sieben Tage untereinander,
„Monat“ die Monatsübersicht mit den Terminen des ausgewählten Tages.
Über das Plus neben dem Tag legt man einen Termin an. Pip ist unten direkt
erreichbar.

Die App benötigt eine Verbindung zum Server. Der Service Worker speichert nur
die öffentliche Offline-Seite. Kalender, Fotos, Chats und Downloads werden
nicht in den Offline-Cache geschrieben. Bei Verbindungsverlust während des Starts
kann man dieselbe Seite erneut laden. Beim Ändern der Offline-Seite auch die
Cache-Version in `public/sw.js` erhöhen.

## Lokale Demo

Vite startet die Demo mit lokalen Beispieldaten ohne Verbindung zu Google.

```sh
bun install
bun run dev
```

`bun run build` erzeugt `dist/`. Mit `bun run preview` lässt sich der Build
lokal prüfen. Für direkte Aufrufe wie `/aufgaben/6` muss der Webserver bei
unbekannten Pfaden `index.html` ausliefern (History-Modus).

## Kinderansicht

Im Kalender öffnet „Kinderansicht“ die Wochenübersicht unter `/kinder`.
Sie zeigt die Termine von Montag bis Sonntag. „Heute“ führt zur aktuellen
Woche zurück. Bei einem Datumswechsel aktualisiert sich die Ansicht automatisch.

Für ein eigenes Display unter „Einstellungen → Wanddisplay“ einen Namen
eingeben und einen Link erstellen. Den QR-Code mit dem Tablet scannen oder
den einmalig sichtbaren Link kopieren. Auf dem Tablet ohne angemeldetes
Elternkonto öffnen und als Lesezeichen speichern. Für ein anderes Gerät
die HTTPS-Adresse des VPS verwenden.

Jeder mit dem Link `/kinder#token=…` kann die aktuelle Woche sowie jeweils
vier Wochen davor und danach lesen. Sichtbar sind Titel, Tage, Uhrzeiten,
Symbole und Initialen. Der Browser sendet das Token im Authorization-Header
an die Wochenansicht. Der Server speichert nur den Hash. Bei Verlust unter
„Wanddisplay“ den Link sperren. Ein geöffnetes Display aktualisiert sich
jede Minute und beim Zurückkehren in den Tab.

Die Bilder der Aktivitäten stammen aus [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)
von Microsoft ([MIT-Lizenz](public/week/LICENSE.txt)).

## Code prüfen

`bun run check` führt [Fallow](https://fallow.tools/docs/analysis/), den
TypeScript-Check, die Tests und den Vite-Build aus. Mit `bun run fallow`
erscheint der ausführliche Bericht zu ungenutztem Code, Duplikaten und
Komplexität. `bun run fallow --no-cache` analysiert die Dateien neu.

[Die Fallow-Konfiguration](.fallowrc.json) beschreibt zwei Einstiegspunkte,
die sich aus den Imports allein nicht ergeben. Vite lädt den Three.js-Katalog
für TresJS über `resolveId`. Der Flue-Test startet den Worker `pip.ts` als
eigenen Prozess. Die regulären Prüfungen umfassen auch das Experiment.
Seine [Offline-Dokumenttests](experiments/pip-flue/README.md) laufen separat.

## Orientierung im Code

`src/main.js` startet die App. `src/App.vue` verbindet Navigation, aktuelle
Seite, Detailbereich und Hinweise. `@/` verweist auf `src/`.

| Ordner unter `src/` | Zuständigkeit |
| --- | --- |
| `router/` | Routen, Browser-Verlauf und Links zu Einträgen |
| `views/` | Eigenständige Seiten wie `CalendarView.vue` |
| `components/` | Komponenten nach Bereich, allgemeine Bausteine unter `ui/` |
| `composables/` | Reaktive Logik für Kalender, Datum und Seitenpanel |
| `stores/` | Gemeinsamer Zustand und Aktionen für Einträge, Familie, Chat und UI |
| `data/` | Beispieldaten, Laden und Migration gespeicherter Einträge |
| `utils/` | Datumsfunktionen ohne Vue-Abhängigkeit |
| `assets/styles/` | Globale Styles, eingebunden über `main.css` |

Die Startseite nutzt `components/items/ItemChecklist.vue` mit dem Prop
`preview` für die Kurzansicht der Aufgaben. `PipChat.vue` ist sowohl unter
`/pip` als auch im Seitenpanel verfügbar.
