# Kinly auf einem eigenen VPS betreiben

Kinly läuft als Docker-Compose-Projekt mit zwei Diensten:

- **app**: der Bun-Server mit dem gebauten Frontend. Er veröffentlicht keinen Port, sondern ist nur im internen Netz `kinly` erreichbar.
- **caddy**: übernimmt HTTPS mit automatischen Let's-Encrypt-Zertifikaten auf Port 80/443 und leitet an `app:3000` weiter.

Dazu kommt der Einmal-Job **backup** (Profil `tools`). `docker compose up` startet ihn nie; er läuft nur, wenn man ihn aufruft.

Daten, Geheimnisse und Backups liegen getrennt voneinander:

| Was                               | Wo auf dem VPS                   | Im Container                     |
| --------------------------------- | -------------------------------- | -------------------------------- |
| App-Daten (SQLite, `auth.secret`) | Docker-Volume `kinly_kinly-data` | `/data/family`                   |
| Geheimnisse und Einstellungen     | `/etc/kinly/` (root, `0700`)     | nur einzelne Dateien als Secrets |
| Verschlüsselte Backups            | `/var/backups/kinly/`            | `/backups` (nur im Backup-Job)   |
| Backup-Schlüssel                  | `/etc/kinly/backup.key`          | nur im Backup-Job                |

Die App sieht den Backup-Schlüssel nie, und im Backup-Verzeichnis liegt nur Chiffretext.

## 1. Server vorbereiten

Voraussetzungen sind Debian 12 oder Ubuntu 24.04 mit curl, OpenSSL, Docker Engine und dem Compose-Plugin, eine Domain mit A/AAAA-Eintrag auf den VPS und eine Firewall, die nur 22, 80 und 443 (TCP und UDP) öffnet.

Das Repository ist privat. Der Server bekommt deshalb einen eigenen Deploy-Key, der nur lesen darf:

```sh
sudo ssh-keygen -t ed25519 -N '' -f /root/.ssh/kinly_deploy
sudo cat /root/.ssh/kinly_deploy.pub
```

Die Ausgabe auf GitHub unter „Settings → Deploy keys“ ohne Schreibrechte eintragen. Danach:

```sh
sudo git clone -c core.sshCommand='ssh -i /root/.ssh/kinly_deploy' \
  git@github.com:<konto>/<repository>.git /opt/kinly
sudo install -d -m 0700 /etc/kinly
sudo install -d -m 0700 -o 1000 -g 1000 /var/backups/kinly
```

Der Container läuft als Benutzer `bun` (UID 1000). Deshalb gehört ihm das Backup-Verzeichnis.

## 2. Geheimnisse anlegen

`/etc/kinly/kinly.env` enthält die Umgebung der App:

```sh
BETTER_AUTH_URL=https://kinly.example.de
GOOGLE_CALENDAR_ID=...@group.calendar.google.com
# Ohne Pip die folgende Zeile weglassen.
ANTHROPIC_API_KEY=sk-ant-...
```

Kommentare immer in eine eigene Zeile schreiben. Hinter einem leeren Wert liest Docker Compose den Kommentar sonst als Wert.

`/etc/kinly/compose.env` enthält die Einstellungen für Compose selbst:

```sh
KINLY_DOMAIN=kinly.example.de
ACME_EMAIL=admin@example.de
# optional:
# KINLY_BACKUP_KEEP_DAILY=14
# KINLY_BACKUP_KEEP_MONTHLY=6
# nur, wenn IPv6 auf dem Server abgeschaltet ist:
# KINLY_IPV6=false
```

Danach kommen der Google-Dienstkontoschlüssel und der Backup-Schlüssel dazu:

```sh
sudo cp calendar-service-account.json /etc/kinly/google-calendar.json
sudo sh -ec 'umask 077; set -C; openssl rand -base64 32 > /etc/kinly/backup.key'
sudo chown 1000:1000 /etc/kinly/google-calendar.json /etc/kinly/backup.key
sudo chmod 0400 /etc/kinly/google-calendar.json /etc/kinly/backup.key
sudo chmod 0600 /etc/kinly/kinly.env /etc/kinly/compose.env
```

> **Den Backup-Schlüssel sofort zusätzlich außerhalb des Servers sichern**, zum Beispiel im Passwortmanager. Ohne ihn lässt sich kein Backup wiederherstellen. Ein Backup, das neben seinem Schlüssel liegt, ist dagegen nicht geschützt.

`PORT`, `KINLY_HOST`, `KINLY_DATA_DIR` und `GOOGLE_APPLICATION_CREDENTIALS` setzt `compose.yaml` selbst; in `kinly.env` gehören sie nicht.

## 3. Erstes Deployment

```sh
cd /opt/kinly
sudo deploy/deploy.sh
```

`deploy.sh` geht so vor:

1. Es bricht ab, wenn der Checkout uncommittete Änderungen hat oder `BETTER_AUTH_URL` nicht zu `KINLY_DOMAIN` passt. In diesem Fall wäre die App zwar erreichbar, würde aber jede Anmeldung ablehnen.
2. Es baut das Image `kinly:<commit>`, sofern es noch nicht lokal vorliegt.
3. Bei einer bestehenden Installation prüft es das bisherige Image und erstellt vor dem Wechsel ein Backup, auch bei gestoppter App. Schlägt das fehl, bricht das Deployment ab.
4. Es erstellt App und Caddy neu und wartet bis zu 120 Sekunden auf die Container. Anschließend prüft curl den HTTPS-Aufruf von `/healthz` über Caddy mit Zertifikatsprüfung. Erst nach erfolgreicher Prüfung wird die neue Version als aktiv vermerkt.
5. Wird die neue Version nicht gesund, gibt es die letzten Log-Zeilen aus, schaltet automatisch auf die vorherige Version zurück und beendet sich mit Fehlercode 1.

Die laufende und die vorherige Version stehen in `/etc/kinly/release` und `/etc/kinly/release.previous`. Für alle anderen Compose-Befehle nimmt man `deploy/kinly-compose`, damit Image-Tag und `compose.env` stimmen:

```sh
sudo deploy/kinly-compose ps
sudo deploy/kinly-compose logs -f app
```

Den ersten Elternzugang legt man im Container an (siehe README, Befehl `parent`):

```sh
sudo deploy/kinly-compose exec app bun run google:check
sudo deploy/kinly-compose exec app bun run parent --list
sudo deploy/kinly-compose exec app bun run parent 1 elternteil@example.com
```

Die Profilnummer vor dem Anlegen anhand der Liste prüfen. Das Passwort nur am verdeckten Prompt eingeben. Danach in Kinly unter „Einstellungen“ eine Authenticator-App und einen Passkey einrichten. Backup-Codes außerhalb von Kinly aufbewahren. Bei Geräteverlust hilft die [Wiederherstellung](../docs/recovery.md).

`google:check` ruft nur [die Zugriffsrolle](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) ab. Es liest keine Termininhalte und ändert den Kalender nicht. Einen temporären Termin in Kinly anlegen, von einem zweiten Gerät aus verschieben und löschen. Für das Wanddisplay einen eigenen Link anlegen. Unter „Einstellungen“ die geschätzte [Pip-Nutzung](../docs/pip-usage.md) prüfen. Die Variablen aus `.env.example` für das Budget können in `kinly.env` gesetzt werden.

## 4. Update und Rollback

Ein Update besteht aus zwei Befehlen:

```sh
cd /opt/kinly
sudo git pull --ff-only
sudo deploy/deploy.sh
```

Mit jedem Update wachsen Docker-Images und Build-Cache. Den Platzbedarf zeigt `sudo docker system df`. `sudo docker builder prune` leert den Build-Cache. Alte Images einzeln mit `sudo docker image rm kinly:<tag>` löschen, die Tags aus `release` und `release.previous` aber behalten. Kein `docker system prune -a` verwenden, das entfernt auch das Image für den Rollback.

Für einen manuellen Rollback auf die vorherige Version:

```sh
sudo deploy/deploy.sh rollback
```

Ein Rollback tauscht nur den Code. Hat die neuere Version das Datenbankschema geändert (better-auth- oder Kinly-Migrationen), kann die alte Version mit den neuen Daten scheitern. Dann stellt man zusätzlich das Backup wieder her, das `deploy.sh` vor dem Update angelegt hat (Abschnitt 6). Alle Änderungen seit diesem Backup gehen dabei verloren.

### Wenn ein Rollback wegen der Datenbank scheitert

Vor dem Neustart das passende frühere Image anhand der Sicherung `kinly-before-<Tag>-<Zeit>.kbak` identifizieren. Bei einem fehlgeschlagenen manuellen Rollback bleibt `release` noch auf dem neuen Stand. Die App dann **nicht** mit einem normalen `up` starten. Zuerst beide Dienste stoppen und das alte Archiv mit dem aktuell verfügbaren Backup-Werkzeug prüfen und wiederherstellen. Die Versionsdateien vor dem Wechsel kontrollieren.

```sh
cd /opt/kinly
sudo cat /etc/kinly/release /etc/kinly/release.previous
sudo deploy/kinly-compose stop app caddy
# Archiv durch den tatsächlichen Dateinamen ersetzen.
archive=/backups/kinly-before-0123456789ab-20261216T031500Z.kbak
sudo deploy/kinly-compose run --rm --no-deps backup verify "$archive"
sudo deploy/kinly-compose run --rm --no-deps backup restore "$archive" --replace
```

- Steht der Tag des Archivs in `release.previous`, jetzt `sudo deploy/deploy.sh rollback` ausführen. Das Skript wählt explizit das vorherige Image, prüft die Erreichbarkeit und aktualisiert erst dann die Versionsdateien.
- Ist nach einem gescheiterten automatischen Update noch `release` der Tag des Archivs, mit `sudo deploy/kinly-compose up -d --no-build --wait app caddy` starten.
- Bei abweichenden Tags zuerst das Archiv und das zugehörige Image zuordnen. Das Rollback wechselt nur das App-Image. Bei Änderungen an Compose oder Caddy zusätzlich die passende Konfiguration aus dem Versionsstand wiederherstellen.

## 5. Automatische Backups

```sh
sudo cp deploy/systemd/kinly-backup.* /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kinly-backup.timer
sudo systemctl start kinly-backup.service   # sofort testen
ls -l /var/backups/kinly
```

So arbeitet der Backup-Job:

- Er sichert `kinly.sqlite`, `auth.sqlite` und `auth.secret`. Google-Termine, die Konfiguration in `/etc/kinly` und veraltete Flue-Arbeitsdateien sind nicht enthalten. Den Kalender regelmäßig separat bei Google exportieren. Die App prüft jedes verschlüsselte Archiv. Die temporären Kopien müssen in den 512 MiB großen Arbeitsspeicher unter `/tmp` passen. Bei vielen Dokumenten den Speicherbedarf und den Status des Timers prüfen.
- Die Datenbanken kopiert er mit `VACUUM INTO`. Das ist ein konsistenter Schnappschuss innerhalb einer Lesetransaktion, auch während die App läuft. Dateien werden nie roh kopiert, auch keine `-wal`-Dateien.
- Jeder Schnappschuss besteht `PRAGMA integrity_check`. Das Archiv bekommt SHA-256-Prüfsummen und wird mit AES-256-GCM verschlüsselt. Bevor das Backup als fertig gilt, entschlüsselt der Job es einmal probeweise und prüft es.
- Er schreibt zuerst `*.partial` und benennt die Datei danach atomar um. Ein abgebrochener Lauf hinterlässt deshalb kein halbes Backup.
- Aufbewahrt werden das neueste Backup der letzten 14 Tage, die ein Backup haben, und das neueste der letzten 6 Monate. Das jüngste Backup wird nie gelöscht. Vor einem Update angelegte Archive heißen `kinly-before-<Tag>-<Zeit>.kbak`. Sie sind von der automatischen Bereinigung ausgenommen. Alte Update-Archive nach erfolgreicher Prüfung der neuen Version und Ablauf der benötigten Rollback-Frist manuell bereinigen. Den freien Plattenplatz und die externe Aufbewahrung überwachen.

Ein Backup lässt sich jederzeit prüfen, ohne etwas zu verändern:

```sh
sudo deploy/kinly-compose run --rm backup verify /backups/kinly-20261216T031500Z.kbak
```

### Offsite-Kopie

Wenn `rclone` auf dem Host installiert und eingerichtet ist, kopiert der Timer nach jedem Backup alle `kinly-*.kbak` an ein entferntes Ziel. Das Ziel trägt man in `/etc/kinly/offsite.env` ein:

```sh
KINLY_OFFSITE_REMOTE=storagebox:kinly-backups
```

Das Skript verwendet `rclone copy --immutable` und löscht deshalb nie etwas am Ziel. Die Aufbewahrung dort regelt man beim Anbieter, zum Beispiel per Lifecycle-Regel oder mit Snapshots der Storage Box. Am besten bekommt der Zugang nur Schreibrechte und keine Löschrechte, damit ein kompromittierter Server die Offsite-Kopien nicht zerstören kann. Ist `KINLY_OFFSITE_REMOTE` leer, überspringt das Skript die Offsite-Kopie.

## 6. Wiederherstellen

Die App muss dafür gestoppt sein. Eine exklusive SQLite-Sperre außerhalb des Datenordners verhindert den Austausch, während die App, ein Backup oder die Kontoverwaltung noch geöffnet sind. Der Restore verweigert die Arbeit, solange `http://app:3000/healthz` antwortet oder eine nicht leere `-wal`-Datei auf einen laufenden oder abgestürzten Prozess hinweist.

```sh
cd /opt/kinly
sudo deploy/kinly-compose stop app caddy
sudo deploy/kinly-compose run --rm --no-deps backup verify /backups/<datei>.kbak
sudo deploy/kinly-compose run --rm --no-deps backup restore /backups/<datei>.kbak --replace
sudo deploy/kinly-compose up -d --wait app caddy
```

Bei jeder Wiederherstellung werden Sitzungen, vertrauenswürdige Geräte und Display-Links zurückgesetzt. Danach erneut anmelden und für jedes Display einen neuen Link erstellen. Passwörter, Passkeys und MFA entsprechen dem Sicherungszeitpunkt. Bei Schlüsselverlust oder einem Sicherheitsvorfall zuerst bei gestopptem Caddy [betroffene Konten absichern](../docs/recovery.md).

Die Wiederherstellung hat drei Schritte

1. Das Skript entschlüsselt das Backup und prüft Manifest, Prüfsummen und `integrity_check` in einem Staging-Verzeichnis. Ist etwas falsch, bleiben die Live-Daten unangetastet.
2. Das bisherige Datenverzeichnis benennt es in `/data/family.pre-restore-<zeit>` um. Es wird nicht gelöscht.
3. Das geprüfte Staging-Verzeichnis benennt es atomar in `/data/family` um.

Hat alles funktioniert, kann man das `pre-restore`-Verzeichnis später von Hand löschen:

```sh
sudo deploy/kinly-compose run --rm --no-deps --entrypoint sh backup -c 'ls /data'
```

### Auf einem neuen Server

Zuerst die Schritte 1 bis 2 ausführen und den gesicherten `backup.key` nach `/etc/kinly/backup.key` legen. Danach die Backup-Datei nach `/var/backups/kinly/` kopieren, das Image bauen (`docker build -t kinly:restore .` und `echo restore | sudo tee /etc/kinly/release`), den Restore ohne `--replace` laufen lassen und anschließend `deploy/deploy.sh` ausführen.

### Restore regelmäßig üben

Einmal im Quartal ein Backup in ein neues temporäres Verzeichnis zurückspielen. Dies funktioniert bei laufender App. `--target` ist auf neue Pfade unter `/tmp` im Container beschränkt und kann nicht mit `--replace` kombiniert werden.

```sh
sudo deploy/kinly-compose run --rm --no-deps backup restore /backups/<datei>.kbak --target /tmp/probe/family
```

## 7. Sicherheit im Überblick

- **Netz:** Nur Caddy veröffentlicht Ports. Die App lauscht im Container auf `0.0.0.0:3000`, ist aber nur über das interne Docker-Netz erreichbar.
- **Client-IP:** Caddy ersetzt jedes `X-Forwarded-For`, das ein Client mitschickt, durch die echte Gegenstelle. Die App übernimmt diesen Header nur, wenn die Verbindung von Caddys fester Adresse `172.30.0.2` kommt (`KINLY_TRUSTED_PROXIES`), und auch dann nur den letzten Eintrag. Von allen anderen Gegenstellen gilt die Socket-Adresse, also kann sich niemand im Rate-Limiting eine fremde IP zulegen. Das Docker-Netz hat dafür auch IPv6, sonst erschienen alle IPv6-Besucher unter derselben Gateway-Adresse. Lokal (`bun run local`) zählt wie bisher immer die Socket-Adresse.
- **Header:** Die App setzt `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` und `Cross-Origin-Opener-Policy`. Caddy ergänzt HSTS.
- **Container:** Das Root-Dateisystem ist schreibgeschützt, alle Capabilities sind entfernt, `no-new-privileges` ist gesetzt und der Prozess läuft ohne Root-Rechte als `bun`. Dazu kommen Speicher- und PID-Limits und rotierte Logs.
- **Healthcheck:** `/healthz` antwortet nur mit `ok` (200) oder `unavailable` (503). Dafür prüft Kinly das Schema beider Datenbanken. Die Prüfung umfasst keine externen Dienste. Docker, `deploy.sh` und Caddy verwenden ihn.
- **Herunterfahren:** Bei `SIGTERM` nimmt die App keine neuen Verbindungen mehr an. Laufende Anfragen, auch Pip-Streams, haben bis zu 10 Sekunden Zeit. Danach stoppt sie Pip, schreibt das WAL zurück (`wal_checkpoint(TRUNCATE)`) und schließt die Datenbanken. Docker wartet bis zu 60 Sekunden.

## Bekannte Grenzen

- Ein Backup wird vollständig im Arbeitsspeicher aufgebaut und verschlüsselt (`/tmp` ist im Backup-Job auf 512 MB begrenzt). Für die Datenmenge einer Familie reicht das. Wachsen die Datenbanken über einige hundert MB, muss auf Streaming umgestellt werden.
- Die Verschlüsselung ist symmetrisch. Wer Root-Zugriff auf den VPS hat, kann mit `/etc/kinly/backup.key` die Backups lesen, hat dann aber ohnehin auch die Live-Daten.
- Der Google-Dienstkontoschlüssel und die Dateien in `/etc/kinly` stecken nicht im Backup. Sie gehören in den Passwortmanager.
- Das Basis-Image ist nur über den Tag (`oven/bun:1.4.5`) fixiert, nicht über einen Digest.
