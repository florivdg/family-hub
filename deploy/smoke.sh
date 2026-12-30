#!/bin/sh
# Local and CI rehearsal behind a throwaway Traefik, with isolated volumes and
# networks and no published ports.
set -eu
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
project="kinlytest$(openssl rand -hex 8)"
export KINLY_IMAGE=kinly KINLY_TAG="$project" KINLY_DOMAIN=kinly.example.test
export TRAEFIK_NETWORK="$project-proxy" TRAEFIK_CERTRESOLVER=none
export KINLY_GOOGLE_CREDENTIALS="$work/google.json" KINLY_BACKUP_KEY="$work/backup.key"
export KINLY_BACKUP_HOST_DIR="$work/backups"
mkdir "$work/backups"
printf '%s\n' 'GOOGLE_CALENDAR_ID=synthetic' > "$work/stack.env"
printf '%s\n' '{"type":"service_account","client_email":"offline@example.test","private_key":"synthetic"}' > "$KINLY_GOOGLE_CREDENTIALS"
openssl rand -base64 32 > "$KINLY_BACKUP_KEY"
# Docker Desktop maps bind mounts to its own uid. CI runs as a different uid.
# These fixtures contain no credentials and their parent directory is private.
chmod 644 "$KINLY_GOOGLE_CREDENTIALS" "$KINLY_BACKUP_KEY"
chmod 777 "$work/backups"
cat > "$work/isolated.yml" <<YAML
services:
  kinly:
    build: $PWD
  # Stands in for the Traefik of the VPS and sees only this project. It serves
  # its self-signed certificate because the resolver does not exist.
  proxy:
    image: traefik:v3.8
    command:
      - --entrypoints.websecure.address=:443
      - --providers.docker.exposedbydefault=false
      - --providers.docker.constraints=Label(\`com.docker.compose.project\`,\`$project\`)
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    networks:
      traefik:
        aliases: [kinly.example.test]
networks:
  default:
    internal: true
YAML
compose(){
  docker compose -p "$project" --env-file "$work/stack.env" -f compose.yaml -f "$work/isolated.yml" "$@"
}
cleanup(){
  compose down -v >/dev/null 2>&1 || true
  docker image rm "kinly:$project" >/dev/null 2>&1 || true
  docker network rm "$TRAEFIK_NETWORK" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
docker network create --internal "$TRAEFIK_NETWORK" >/dev/null
compose --profile tools config -q
compose build kinly
# Komodo runs this before every deploy, also before the first one.
compose run --rm --no-deps backup create update
compose up -d --wait --wait-timeout 80 kinly proxy
# Two visitors with their own addresses in the Traefik network. The first runs
# into the login limit despite forged X-Forwarded-For headers. That must not
# lock out the second.
visitor='
 const site="https://kinly.example.test", tls={rejectUnauthorized:false};
 const signIn=(n)=>fetch(site+"/api/auth/sign-in/email",{method:"POST",tls,
  headers:{origin:site,"content-type":"application/json","x-forwarded-for":"198.51.100."+n},
  body:JSON.stringify({email:"nobody@example.test",password:"not-a-password"})}).then(r=>r.status);
 const healthy=()=>fetch(site+"/healthz",{tls}).then(async r=>r.ok && (await r.text()).trim()==="ok",()=>false);
 for (let i=0; !(await healthy()); i++) {
  if (i===40) throw new Error("Kinly is not reachable through Traefik");
  await Bun.sleep(500);
 }
 let status; for (let n=1; n<=Number(process.argv[1]); n++) status=await signIn(n);
 if (status!==Number(process.argv[2])) throw new Error("Sign-in answered "+status);'
compose exec -T kinly bun -e "$visitor" 6 429
docker run --rm --network "$TRAEFIK_NETWORK" "kinly:$project" bun -e "$visitor" 1 401
printf '%s\n' "synthetic-$(openssl rand -hex 16)" | compose exec -T kinly bun run parent 0 test@example.test
compose run --rm --no-deps backup create
printf '%s\n' "second-$(openssl rand -hex 16)" | compose exec -T kinly bun run parent 1 later@example.test
set -- "$work"/backups/kinly-*.kbak
file="/backups/$(basename "$1")"
compose run --rm --no-deps backup verify "$file"
compose run --rm --no-deps backup restore "$file" --target /tmp/rehearsal/family
compose stop kinly
compose run --rm --no-deps backup restore "$file" --replace
compose up -d --wait --wait-timeout 80 kinly
compose exec -T kinly bun -e '
 const {Database}=await import("bun:sqlite");
 const db=new Database("/data/family/auth.sqlite",{readonly:true});
 if (db.query("SELECT id FROM user WHERE email=?").get("later@example.test")) process.exit(1);
 if (!db.query("SELECT id FROM user WHERE email=?").get("test@example.test")) process.exit(1)'
echo "Container, Traefik, login limit, encrypted backup and restored account verified."
