#!/bin/sh
# Local and CI rehearsal with isolated volumes and no published ports.
set -eu
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
project="kinlytest$(openssl rand -hex 8)"
export KINLY_TAG="$project" KINLY_DOMAIN=http://kinly.example.test ACME_EMAIL=admin@example.test
export KINLY_GOOGLE_CREDENTIALS="$work/google.json" KINLY_BACKUP_KEY="$work/backup.key"
export KINLY_ENV_FILE="$work/app.env" KINLY_BACKUP_HOST_DIR="$work/backups"
mkdir "$work/backups"
printf '%s\n' 'BETTER_AUTH_URL=https://kinly.example.test' 'GOOGLE_CALENDAR_ID=synthetic' > "$KINLY_ENV_FILE"
printf '%s\n' '{"type":"service_account","client_email":"offline@example.test","private_key":"synthetic"}' > "$KINLY_GOOGLE_CREDENTIALS"
openssl rand -base64 32 > "$KINLY_BACKUP_KEY"
# Docker Desktop maps bind mounts to its own uid. CI runs as a different uid.
# These fixtures contain no credentials and their parent directory is private.
chmod 644 "$KINLY_GOOGLE_CREDENTIALS" "$KINLY_BACKUP_KEY"
chmod 777 "$work/backups"
cat > "$work/isolated.yml" <<'YAML'
services:
  caddy:
    ports: !reset []
networks:
  kinly:
    internal: true
YAML
compose(){
  docker compose -p "$project" --env-file "$KINLY_ENV_FILE" -f compose.yaml -f "$work/isolated.yml" "$@"
}
cleanup(){
  compose down -v >/dev/null 2>&1 || true
  docker image rm "kinly:$project" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
compose --profile tools config -q
compose build app
compose up -d --wait --wait-timeout 80 app caddy
compose exec -T app bun -e '
 const r=await fetch("http://caddy/healthz",{headers:{Host:"kinly.example.test"}});
 if (!r.ok || (await r.text()).trim() !== "ok") process.exit(1)'
printf '%s\n' "synthetic-$(openssl rand -hex 16)" | compose exec -T app bun run parent 0 test@example.test
compose run --rm --no-deps backup create
printf '%s\n' "second-$(openssl rand -hex 16)" | compose exec -T app bun run parent 1 later@example.test
set -- "$work"/backups/kinly-*.kbak
file="/backups/$(basename "$1")"
compose run --rm --no-deps backup verify "$file"
compose run --rm --no-deps backup restore "$file" --target /tmp/rehearsal/family
compose stop app caddy
compose run --rm --no-deps backup restore "$file" --replace
compose up -d --wait --wait-timeout 80 app
compose exec -T app bun -e '
 const {Database}=await import("bun:sqlite");
 const db=new Database("/data/family/auth.sqlite",{readonly:true});
 if (db.query("SELECT id FROM user WHERE email=?").get("later@example.test")) process.exit(1);
 if (!db.query("SELECT id FROM user WHERE email=?").get("test@example.test")) process.exit(1)'
echo "Container, proxy, encrypted backup and restored account verified."
