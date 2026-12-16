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
| `utils/` | Datumsfunktionen und Einkaufskategorien ohne Vue-Abhängigkeit |
| `assets/styles/` | Globale Styles, eingebunden über `main.css` |

Aufgaben und Einkauf nutzen beide `components/items/ItemChecklist.vue`.
Der Router setzt für den Einkauf das Prop `shopping`. Die Startseite nutzt
`preview` für die Kurzansicht. `PipChat.vue` ist sowohl unter `/pip` als auch
im Seitenpanel verfügbar.
