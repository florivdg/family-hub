# Kinly

Familienplaner mit Vue 3, Pinia Colada und Bun. Auf dem Server ist ein
gemeinsamer Google-Kalender die Quelle für alle Termine. Aufgaben, Familiennamen
und Farbschema bleiben pro Browser gespeichert. Der Chat verwendet lokale
Demoantworten. Der [Flue-Test mit Haiku 5.5](experiments/pip-flue/README.md)
läuft separat.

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
bun run check:calendar
bun run build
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
Versionskonflikt den Termin erneut öffnen. Die Familienmitglieder sollten auf
allen Geräten in derselben Reihenfolge stehen.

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
