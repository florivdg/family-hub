# Kinly mit Komodo und Traefik betreiben

Kinly läuft als Komodo-Stack hinter dem vorhandenen Traefik unter `kinly.example.com`:

- **CI** prüft jeden Push auf `main` und veröffentlicht danach das Image `ghcr.io/florivdg/family-hub`.
- **Komodo** klont das Repository, holt das Image und startet den Dienst **kinly**. Er veröffentlicht keinen Port.
- **Traefik** übernimmt HTTPS und leitet an `kinly:3000` weiter. Die Labels stehen in [compose.yaml](../compose.yaml).

Dazu kommt der Einmal-Job **backup** (Profil `tools`). `docker compose up` startet ihn nie. Er läuft vor jedem Deployment und nachts über einen systemd-Timer.

| Was                               | Wo auf dem Server                               | Im Container                   |
| --------------------------------- | ----------------------------------------------- | ------------------------------ |
| App-Daten (SQLite, `auth.secret`) | Docker-Volume `kinly_kinly-data`                | `/data/family`                 |
| Einstellungen, Anthropic-Key      | Komodo, erzeugt `/etc/komodo/stacks/kinly/.env` | Umgebungsvariablen             |
| Google-Schlüssel                  | `/etc/kinly/google-calendar.json`               | als Secret in der App          |
| Backup-Schlüssel                  | `/etc/kinly/backup.key`                         | nur im Backup-Job              |
| Verschlüsselte Backups            | `/var/backups/kinly/`                           | `/backups` (nur im Backup-Job) |

Die App sieht den Backup-Schlüssel nie, und im Backup-Verzeichnis liegt nur Chiffretext.

## 1. Voraussetzungen prüfen

- **DNS:** `kinly.example.com` muss direkt auf den Server zeigen. In Cloudflare den Eintrag auf „DNS only“ (graue Wolke) stellen. Mit aktivem Proxy sieht Traefik nur Adressen von Cloudflare. Dann teilen sich fremde Besucher das Anmeldelimit, und Cloudflare kann alle Familiendaten im Klartext mitlesen.
- **Traefik:** Netzwerk, Entrypoint und Zertifikats-Resolver müssen zu den Werten im Stack passen. Vorgabe sind `traefik_system_traefik`, `websecure` und `le`. Am Entrypoint dürfen weder `forwardedHeaders.insecure` noch `forwardedHeaders.trustedIPs` gesetzt sein, sonst können Besucher ihre Adresse für das Anmeldelimit selbst wählen.
- **Traefik-Netz:** Jeder Container darin erreicht Kinly direkt. Nur vertrauenswürdige Dienste gehören in dieses Netz. Hat der Server eine IPv6-Adresse im DNS, braucht das Netz ebenfalls IPv6. `docker network inspect traefik_system_traefik --format '{{.EnableIPv6}}'` sollte dann `true` ausgeben. Andernfalls erscheinen alle IPv6-Besucher unter derselben Gateway-Adresse. Ohne IPv6 im Netz den AAAA-Eintrag weglassen.

## 2. Schlüssel auf dem Server anlegen

Zuerst den JSON-Schlüssel des Google-Dienstkontos auf den Server kopieren und im selben Ordner ausführen:

```sh
sudo install -d -m 0700 /etc/kinly
sudo install -d -m 0700 -o 1000 -g 1000 /var/backups/kinly
sudo cp calendar-service-account.json /etc/kinly/google-calendar.json
sudo sh -ec 'umask 077; set -C; openssl rand -base64 32 > /etc/kinly/backup.key'
sudo chown 1000:1000 /etc/kinly/google-calendar.json /etc/kinly/backup.key
sudo chmod 0400 /etc/kinly/google-calendar.json /etc/kinly/backup.key
```

Der Container läuft als Benutzer `bun` (UID 1000). Deshalb gehören ihm die Dateien.

> **Den Backup-Schlüssel sofort zusätzlich außerhalb des Servers sichern**, zum Beispiel im Passwortmanager. Ohne ihn lässt sich kein Backup wiederherstellen. Ein Backup, das neben seinem Schlüssel liegt, ist dagegen nicht geschützt.

## 3. Stack in Komodo anlegen

1. **Zugänge:** Repository und Image sind öffentlich, Komodo braucht dafür keine Tokens. Bei einem privaten Fork unter Settings → Providers einen Git-Token mit Lesezugriff und einen Token für `ghcr.io` mit `read:packages` hinterlegen und beide Konten im Stack eintragen.
2. **Variable** (Settings → Variables): `KINLY_ANTHROPIC_API_KEY` anlegen und als geheim markieren. Fehlt sie, übernimmt Komodo den Platzhalter wörtlich als Schlüssel. Ohne Pip stattdessen `ANTHROPIC_API_KEY=` im Stack leer lassen.
3. **Stack:** [kinly.toml](komodo/kinly.toml) über einen Resource Sync einlesen oder die Werte in das Formular übertragen. `server`, `KINLY_DOMAIN` und `GOOGLE_CALENDAR_ID` eintragen und die Traefik-Namen prüfen. Eigene Werte nur in Komodo ändern, nicht im öffentlichen Repository.
4. Warten, bis die CI für `main` durchgelaufen ist, dann **Deploy** auslösen.

Bei jedem Deployment macht Komodo Folgendes:

1. Es holt den aktuellen Stand von `main`.
2. Es erstellt ein verschlüsseltes Backup (`pre_deploy`). Schlägt das fehl, bricht das Deployment ab und die laufende Version bleibt unverändert. Vor dem ersten Deployment gibt es noch nichts zu sichern.
3. Es holt das neue Image, startet die App neu und wartet, bis sie gesund ist (`--wait`).

Die App ist beim Neustart einige Sekunden nicht erreichbar. Wird die neue Version nicht gesund, meldet Komodo einen Fehler. Es wechselt **nicht** von selbst zurück, dafür gibt es den Rollback in Abschnitt 4.

Für die übrigen Befehle auf dem Server diese Hilfsfunktion verwenden. Den Pfad anpassen, falls `stack_dir` in Komodo anders eingestellt ist:

```sh
kinly() { sudo docker compose -f /etc/komodo/stacks/kinly/compose.yaml "$@"; }
kinly ps
curl -fsS https://kinly.example.com/healthz
```

Den ersten Elternzugang legt man im Container an:

```sh
kinly exec kinly bun run google:check
kinly exec kinly bun run parent --list
kinly exec kinly bun run parent 1 elternteil@example.com
```

Die Profilnummer vor dem Anlegen anhand der Liste prüfen. Das Passwort nur am verdeckten Prompt eingeben. Danach in Kinly unter „Einstellungen“ eine Authenticator-App und einen Passkey einrichten. Backup-Codes außerhalb von Kinly aufbewahren. Bei Geräteverlust hilft die [Wiederherstellung](../docs/recovery.md).

`google:check` ruft nur [die Zugriffsrolle](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) ab. Es liest keine Termininhalte und ändert den Kalender nicht. Einen temporären Termin in Kinly anlegen, von einem zweiten Gerät aus verschieben und löschen. Für das Wanddisplay einen eigenen Link anlegen. Unter „Einstellungen“ die geschätzte [Pip-Nutzung](../docs/pip-usage.md) prüfen. Die dort genannten Variablen lassen sich in der Stack-Umgebung setzen.

## 4. Update und Rollback

Für ein Update nach `main` pushen, die CI abwarten und in Komodo **Deploy** auslösen. Ein Push allein ändert auf dem Server nichts.

Neben `latest` bekommt jeder Commit auf `main` ein festes Image `sha-<Commit>`. Für einen Rollback in der Stack-Umgebung `KINLY_TAG=sha-…` auf die letzte funktionierende Version setzen und erneut deployen. Die verfügbaren Tags stehen auf GitHub unter „Packages“. Nach der Korrektur wieder `latest` eintragen.

Ein Rollback tauscht nur das Image. `compose.yaml` kommt weiterhin von `main`. Hat die neuere Version das Datenbankschema geändert (better-auth- oder Kinly-Migrationen), kann die alte Version mit den neuen Daten scheitern. Dann zusätzlich das Backup `kinly-before-update-<Zeit>.kbak` wiederherstellen, das vor dem Update entstanden ist (Abschnitt 6). Alle Änderungen seit diesem Backup gehen dabei verloren. Reihenfolge:

1. App stoppen und Backup zurückspielen, die App aber noch nicht starten.
2. `KINLY_TAG` in Komodo auf die alte Version setzen und deployen.

## 5. Automatische Backups

```sh
sudo cp /etc/komodo/stacks/kinly/deploy/systemd/kinly-backup.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kinly-backup.timer
sudo systemctl start kinly-backup.service   # sofort testen
sudo ls -l /var/backups/kinly
```

Der Dienst erwartet den Stack unter `/etc/komodo/stacks/kinly`. Bei einem anderen `stack_dir` beide Pfade in `kinly-backup.service` anpassen.

So arbeitet der Backup-Job:

- Er sichert `kinly.sqlite`, `auth.sqlite` und `auth.secret`. Google-Termine, die Schlüssel in `/etc/kinly` und veraltete Flue-Arbeitsdateien sind nicht enthalten. Den Kalender regelmäßig separat bei Google exportieren. Die App prüft jedes verschlüsselte Archiv. Die temporären Kopien müssen in den 512 MiB großen Arbeitsspeicher unter `/tmp` passen. Bei vielen Dokumenten den Speicherbedarf und den Status des Timers prüfen.
- Die Datenbanken kopiert er mit `VACUUM INTO`. Das ist ein konsistenter Schnappschuss innerhalb einer Lesetransaktion, auch während die App läuft. Dateien werden nie roh kopiert, auch keine `-wal`-Dateien.
- Jeder Schnappschuss besteht `PRAGMA integrity_check`. Das Archiv bekommt SHA-256-Prüfsummen und wird mit AES-256-GCM verschlüsselt. Bevor das Backup als fertig gilt, entschlüsselt der Job es einmal probeweise und prüft es.
- Er schreibt zuerst `*.partial` und benennt die Datei danach atomar um. Ein abgebrochener Lauf hinterlässt deshalb kein halbes Backup.
- Aufbewahrt werden das neueste Backup der letzten 14 Tage, die ein Backup haben, und das neueste der letzten 6 Monate. Das jüngste Backup wird nie gelöscht. Vor einem Deployment angelegte Archive heißen `kinly-before-update-<Zeit>.kbak`. Sie sind von der automatischen Bereinigung ausgenommen. Alte Update-Archive nach erfolgreicher Prüfung der neuen Version und Ablauf der benötigten Rollback-Frist manuell bereinigen. Den freien Plattenplatz und die externe Aufbewahrung überwachen.

Ein Backup lässt sich jederzeit prüfen, ohne etwas zu verändern:

```sh
kinly run --rm --no-deps backup verify /backups/kinly-20261216T031500Z.kbak
```

### Offsite-Kopie

Wenn `rclone` auf dem Host installiert und eingerichtet ist, kopiert der Timer nach jedem Backup alle `kinly-*.kbak` an ein entferntes Ziel. Das Ziel trägt man in `/etc/kinly/offsite.env` ein:

```sh
KINLY_OFFSITE_REMOTE=storagebox:kinly-backups
```

Das Skript verwendet `rclone copy --immutable` und löscht deshalb nie etwas am Ziel. Die Aufbewahrung dort regelt man beim Anbieter, zum Beispiel per Lifecycle-Regel oder mit Snapshots der Storage Box. Am besten bekommt der Zugang nur Schreibrechte und keine Löschrechte, damit ein kompromittierter Server die Offsite-Kopien nicht zerstören kann. Ist `KINLY_OFFSITE_REMOTE` leer, überspringt das Skript die Offsite-Kopie.

## 6. Wiederherstellen

Die App muss dafür gestoppt sein. Eine exklusive SQLite-Sperre außerhalb des Datenordners verhindert den Austausch, während die App, ein Backup oder die Kontoverwaltung noch geöffnet sind. Der Restore verweigert die Arbeit, solange `http://kinly:3000/healthz` antwortet oder eine nicht leere `-wal`-Datei auf einen laufenden oder abgestürzten Prozess hinweist.

```sh
kinly stop kinly
kinly run --rm --no-deps backup verify /backups/<datei>.kbak
kinly run --rm --no-deps backup restore /backups/<datei>.kbak --replace
kinly up -d --wait kinly
```

Bei jeder Wiederherstellung werden Sitzungen, vertrauenswürdige Geräte und Display-Links zurückgesetzt. Danach erneut anmelden und für jedes Display einen neuen Link erstellen. Passwörter, Passkeys und MFA entsprechen dem Sicherungszeitpunkt. Bei Schlüsselverlust oder einem Sicherheitsvorfall vor dem Neustart der App [betroffene Konten absichern](../docs/recovery.md).

Die Wiederherstellung hat drei Schritte

1. Das Skript entschlüsselt das Backup und prüft Manifest, Prüfsummen und `integrity_check` in einem Staging-Verzeichnis. Ist etwas falsch, bleiben die Live-Daten unangetastet.
2. Das bisherige Datenverzeichnis benennt es in `/data/family.pre-restore-<zeit>` um. Es wird nicht gelöscht.
3. Das geprüfte Staging-Verzeichnis benennt es atomar in `/data/family` um.

Hat alles funktioniert, kann man das `pre-restore`-Verzeichnis später von Hand löschen:

```sh
kinly run --rm --no-deps --entrypoint sh backup -c 'ls /data'
```

### Auf einem neuen Server

Die Abschnitte 1 bis 3 ausführen, dabei aber den gesicherten `backup.key` verwenden, statt einen neuen zu erzeugen. Danach die Backup-Datei nach `/var/backups/kinly/` kopieren, dem Benutzer 1000 zuordnen (`sudo chown 1000:1000`) und wie oben mit `--replace` wiederherstellen.

### Restore regelmäßig üben

Einmal im Quartal ein Backup in ein neues temporäres Verzeichnis zurückspielen. Dies funktioniert bei laufender App. `--target` ist auf neue Pfade unter `/tmp` im Container beschränkt und kann nicht mit `--replace` kombiniert werden.

```sh
kinly run --rm --no-deps backup restore /backups/<datei>.kbak --target /tmp/probe/family
```

## 7. Sicherheit im Überblick

- **Netz:** Nur Traefik veröffentlicht Ports. Die App lauscht im Container auf `0.0.0.0:3000` und ist nur für Container im Traefik-Netz und den Backup-Job erreichbar.
- **Client-IP:** Traefik ersetzt jedes `X-Forwarded-For`, das ein Besucher mitschickt, durch die echte Gegenstelle. Die App übernimmt diesen Header nur von privaten Adressen (`KINLY_TRUSTED_PROXIES`), also von Containern, und auch dann nur den letzten Eintrag. Besucher aus dem Internet können sich damit keine fremde IP für das Anmeldelimit zulegen. Andere Container im Traefik-Netz könnten es. Lokal (`bun run local`) zählt wie bisher immer die Socket-Adresse.
- **Header:** Die App setzt `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy` und HSTS. In Traefik keine weiteren Header-Middlewares dafür einrichten.
- **Container:** Das Root-Dateisystem ist schreibgeschützt, alle Capabilities sind entfernt, `no-new-privileges` ist gesetzt und der Prozess läuft ohne Root-Rechte als `bun`. Dazu kommen Speicher- und PID-Limits und rotierte Logs.
- **Healthcheck:** `/healthz` antwortet nur mit `ok` (200) oder `unavailable` (503). Dafür prüft Kinly das Schema beider Datenbanken. Die Prüfung umfasst keine externen Dienste. Docker und Komodo verwenden ihn. Traefik leitet erst weiter, wenn der Container gesund ist.
- **Herunterfahren:** Bei `SIGTERM` nimmt die App keine neuen Verbindungen mehr an. Laufende Anfragen, auch Pip-Streams, haben bis zu 10 Sekunden Zeit. Danach stoppt sie Pip, schreibt das WAL zurück (`wal_checkpoint(TRUNCATE)`) und schließt die Datenbanken. Docker wartet bis zu 60 Sekunden.

## Bekannte Grenzen

- Ein Backup wird vollständig im Arbeitsspeicher aufgebaut und verschlüsselt (`/tmp` ist im Backup-Job auf 512 MB begrenzt). Für die Datenmenge einer Familie reicht das. Wachsen die Datenbanken über einige hundert MB, muss auf Streaming umgestellt werden.
- Die Verschlüsselung ist symmetrisch. Wer Root-Zugriff auf den VPS hat, kann mit `/etc/kinly/backup.key` die Backups lesen, hat dann aber ohnehin auch die Live-Daten.
- Die Dateien in `/etc/kinly` und die Einstellungen in Komodo stecken nicht im Backup. Schlüssel gehören in den Passwortmanager.
- `/etc/komodo/stacks/kinly/.env` enthält den Anthropic-Key im Klartext. Das Stack-Verzeichnis sollte nur für root lesbar sein (`sudo chmod 700 /etc/komodo/stacks`).
- Das Basis-Image ist nur über den Tag (`oven/bun:1.4.5`) fixiert, nicht über einen Digest.
