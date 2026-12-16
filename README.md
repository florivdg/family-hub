# Kinly

Kinly ist ein Familienplaner mit Vue 3, Pinia Colada und Bun. Auf dem VPS
ist ein gemeinsamer Google-Kalender die Quelle für alle Termine. Aufgaben,
Familienmitglieder, Pip-Nachrichten und Downloads speichert Bun mit Drizzle
und `bun:sqlite`. Das Farbschema bleibt auf dem jeweiligen Gerät.

## Lokal ausprobieren

Mit Bun 1.4.5 aus dem Projektverzeichnis starten.

```sh
bun install --frozen-lockfile
bun run local
```

[Kinly öffnen](http://127.0.0.1:3000) oder direkt die
[Kinderansicht](http://127.0.0.1:3000/kinder) aufrufen. Der lokale Testkalender
startet leer und lässt sich ohne Google verwenden. Termine und Aufgaben bleiben
nach dem Neustart erhalten. Zum Beenden im Terminal Strg+C drücken.

Der lokale Modus ist ausschließlich für den eigenen Rechner gedacht. Er
verwendet keine Anmeldung. Nicht über einen Proxy oder Tunnel freigeben.
Die Testdaten unter `.kinly/local` und die Browserdaten der Vite-Demo werden
nicht in den späteren Familienkalender übernommen.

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
- Alle angemeldeten Geräte sehen denselben Chat mit den letzten 50 Anfragen
  und Antworten. Die Nachrichten, bis zu sechs vorherige Gesprächsrunden
  und bei Bedarf Daten aus den Werkzeugen werden an Anthropic gesendet.
  Auch der lokale Modus verwendet bei aktiviertem Pip die kostenpflichtige API.
  Die App löscht die gespeicherten Gesprächsdaten und Dateien nicht automatisch.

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
   z. B. in einer privaten `.env.local`. Ein langes zufälliges Passwort verwenden.

```sh
bun install --frozen-lockfile
bun run check
bun run start
```

Bun lauscht auf `127.0.0.1:3000`. Einen HTTPS-Reverse-Proxy davorschalten,
der den Authorization-Header durchreicht. Die HTTP-Anmeldung verwendet
`kinly` und `KINLY_PASSWORD`. Alle angemeldeten Geräte haben dieselben
Schreibrechte. Die Kinderansicht ist eine Anzeige, keine eigene Berechtigungsstufe.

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
das gesamte Unterverzeichnis `family` einschließlich beider SQLite-Datenbanken
kopieren. Die eigentlichen Google-Termine liegen bei Google.

Nach der Einrichtung einen Testtermin erstellen, in Google prüfen, in Kinly
verschieben und wieder löschen. Zum Prüfen der Gegenrichtung einen Google-Termin
ändern und die Kalenderseite neu laden. `bun run check` prüft die Anwendung
mit simulierten Google- und Claude-Antworten und baut das Frontend.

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

Die Bilder der Aktivitäten stammen aus [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)
von Microsoft ([MIT-Lizenz](public/week/LICENSE.txt)).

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
