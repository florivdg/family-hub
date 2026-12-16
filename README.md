# Kinly

Familienplaner als Vue-3-Prototyp mit Vue Router und Vite. Die App speichert
Familie, Einträge und Farbschema im Browser. Pip verwendet lokale Demoantworten.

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
Die Termine bleiben lokal im jeweiligen Browser. Es gibt keine Synchronisierung
zwischen Geräten.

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
