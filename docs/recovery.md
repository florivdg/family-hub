# Zugang zu einem Elternkonto wiederherstellen

Nur wer auf dem Kinly-Server Zugriff auf die Daten und das Terminal hat, kann den
Zugang zurücksetzen. Es gibt dafür keinen öffentlichen Link und keinen E-Mail-Versand.
Prüfe zuerst persönlich, welchem Elternteil du hilfst. Wer noch einen Passkey oder
einen Backup-Code hat, kann sich damit anmelden und die Anmeldeverfahren in den
Einstellungen prüfen. Ein Backup-Code ersetzt den zweiten Schritt nach dem Passwort.

## Konto auswählen

Im Projektverzeichnis mit demselben Dienstkonto, `KINLY_DATA_DIR` und
`BETTER_AUTH_URL` wie beim Server arbeiten. Für die lokale Testumgebung bei
**jedem** Befehl direkt nach `parent` die Option `--local` einfügen. Vor dem
Zurücksetzen neue Anfragen an Kinly unterbinden und laufende Anmeldungen abschließen
lassen, damit keine bereits begonnene Anmeldung nachträglich eine Sitzung anlegt.

```sh
bun run parent --list
```

Die Profilnummer und die Rolle `parent` prüfen. In den Beispielen steht `1`
für das betroffene Profil. Kinder und Profile ohne bestehendes Elternkonto
lassen sich nicht zurücksetzen.

### Im Compose-Betrieb

Den Eingang über Caddy und die App anhalten. Die Kontoverwaltung läuft anschließend mit dem bestehenden Volume und den Einstellungen des App-Containers.

```sh
cd /opt/kinly
sudo deploy/kinly-compose stop caddy app
sudo deploy/kinly-compose run --rm --no-deps app bun run parent --list
sudo deploy/kinly-compose run --rm --no-deps app bun run parent --reset-password 1
sudo deploy/kinly-compose up -d --no-build --wait app caddy
```

Für den Verlust aller Faktoren den Reset-Befehl durch die unten beschriebene vollständige Wiederherstellung ersetzen. Fehlt bei einem bestehenden Konto `auth.secret`, die passende Sicherung wiederherstellen. Kinly bricht den Start ab, wenn nur eine der beiden Dateien `auth.sqlite` und `auth.secret` vorhanden ist.

## Nur das Passwort vergessen

```sh
bun run parent --reset-password 1
```

Passkeys, Authenticator-App und vorhandene Backup-Codes bleiben gültig.
Bei einem verlorenen Gerät mit Passkey stattdessen die vollständige
Wiederherstellung wählen.

## Passkey oder zweiten Faktor verloren

```sh
bun run parent --recover-account 1 --remove-factors
```

Die Option `--remove-factors` bestätigt das Entfernen **aller** Passkeys,
Authenticator-Schlüssel und Backup-Codes dieses Kontos. Auch hier ist ein neues
Passwort nötig. Bis zur erneuten Einrichtung reicht das Passwort zur Anmeldung aus.

## Neues Passwort und Nachkontrolle

Ein neues, einmaliges Passwort mit 12 bis 128 Zeichen am verdeckten Prompt zweimal
eingeben. Niemals als Argument, in einer Umgebungsvariable oder im Shell-Verlauf
ablegen. Bei automatisierter Eingabe liest das Skript eine Zeile von der
Standardeingabe. Dafür nur eine sichere Quelle verwenden.

Beide Befehle beenden alle Sitzungen des Kontos, widerrufen das Vertrauen in
gespeicherte Geräte und verwerfen ausstehende Anmeldeschritte dieses Elternteils.
Die Profilnummer, E-Mail-Adresse, privaten Inhalte und das andere Konto bleiben
erhalten. Falls der Befehl fehlschlägt, Profilnummer, Datenverzeichnis, vorhandene
Datei `auth.secret` und Passwortvorgaben prüfen.

Zugriff wieder freigeben, mit dem neuen Passwort anmelden und unter
„Einstellungen“ die Anmeldeverfahren prüfen. Nach vollständiger Wiederherstellung
sofort den Authenticator und neue Passkeys einrichten, neue Backup-Codes sicher
verwahren und alte Einträge im Passwortmanager entfernen.
