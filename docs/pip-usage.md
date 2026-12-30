# Pip, Kosten und private Chats

Unter **Einstellungen → Pip-Nutzung** sehen beide Eltern die Schätzung für den gesamten Haushalt im laufenden Kalendermonat (Europe/Berlin). Die Übersicht enthält Summen, keine Nachrichtentexte oder Chatnamen. Die Abrechnung von Anthropic ist maßgeblich.

## Monatsbudget

Vor einem Modellaufruf reserviert Kinly in einer SQLite-Schreibtransaktion einen Betrag. Passt dieser nicht mehr ins Budget, bleibt die Anfrage lokal. Nach der Antwort ersetzt der geschätzte Preis die Reservierung. Anfragen ohne bekannte Nutzung behalten vorsichtshalber ihre Reservierung als Kosten. Offene Reservierungen nach einem Absturz verfallen nach 15 Minuten.

Der Betrag ist **kein garantiertes Ausgabenlimit**. Bereits laufende Anfragen können zusammen mehr kosten als reserviert. Laufzeitkosten der gehosteten Code-Ausführung und andere Anwendungen mit demselben Schlüssel sind nicht erfasst. Ein separates Ausgabenlimit beim Anbieter ist sinnvoll.

| Variable                   | Vorgabe | Bedeutung                                        |
| -------------------------- | ------: | ------------------------------------------------ |
| `PIP_MONTHLY_BUDGET_USD`   |      10 | Familienbudget in USD, 0 blockiert Modellaufrufe |
| `PIP_RESERVE_CHAT_USD`     |    0.05 | Reservierung pro Chat- oder Werkzeugaufruf       |
| `PIP_RESERVE_DOCUMENT_USD` |    0.25 | Reservierung pro Dokumentaufruf                  |
| `PIP_RATE_INPUT_USD`       |    0.10 | Eingabe ohne Cache                               |
| `PIP_RATE_OUTPUT_USD`      |    0.50 | Ausgabe                                          |
| `PIP_RATE_CACHE_WRITE_USD` |   0.125 | Cache schreiben, fünf Minuten                    |
| `PIP_RATE_CACHE_READ_USD`  |    0.01 | Cache lesen                                      |

Die vier Tokenpreise gelten pro Million Token. Die Vorgaben entsprechen der [Preisliste für Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/pricing) bei globalem Routing. Übersteigt die Eingabe einschließlich Cache 100.000 Token, rechnet Kinly für diesen Aufruf mit dem fünffachen Preis. Bei einer Preisänderung die Variablen in der Komodo-Umgebung des Stacks anpassen und erneut deployen. Bereits verbuchte Kosten bleiben erhalten.

## Daten und Löschung

Die App speichert Chats, Entscheidungen und Downloads pro Elternkonto in `kinly.sqlite`. Flue verarbeitet seine Arbeitsdaten im Speicher, bis die laufenden Antworten abgeschlossen sind. Unter „…“ einen Chat umbenennen oder löschen. Noch laufende Antworten und Bestätigungen zuerst abwarten. Die Löschung entfernt die Unterhaltung und ihre Dateien aus der App. Bestätigte Termine und Aufgaben sowie anonyme Nutzungssummen bleiben erhalten. Alte Sicherungen können bis zum Ablauf der Aufbewahrungsfrist gelöschte Inhalte enthalten. Auch extern gespeicherte Backups berücksichtigen.

Bei der Dokumenterzeugung kopiert Kinly die Ergebnisse der gehosteten Ausführung nach SQLite und fordert die Löschung der von Anthropic gemeldeten Ausgabedateien an. Bei einer Störung oder einem Abbruch können Dateien beim Anbieter verbleiben. Das Serverprotokoll meldet fehlgeschlagene Löschungen. Für übermittelte Inhalte gelten zusätzlich die Bedingungen des Anbieters.

Bei einem Upgrade von einer Testversion kann noch eine frühere `flue.sqlite` mit Arbeitskopien privater Chats im Datenverzeichnis liegen. Kinly verwendet sie nicht mehr. Sie ist von neuen Sicherungen ausgenommen. Alte Testverzeichnisse und Sicherungen geschützt aufbewahren und nach Prüfung der Migration bereinigen.
