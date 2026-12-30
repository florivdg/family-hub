#!/bin/sh
# Builds the checked-out commit, backs up, switches over and rolls back
# automatically if the new version does not become healthy.
#
#   deploy/deploy.sh            deploy the current checkout
#   deploy/deploy.sh rollback   go back to the previous image
set -eu
STATE_DIR="${KINLY_STATE_DIR:-/etc/kinly}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE="$ROOT/deploy/kinly-compose"
WAIT="${KINLY_HEALTH_TIMEOUT:-120}"
cd "$ROOT"

current="$(sed -n 1p "$STATE_DIR/release" 2>/dev/null || true)"
previous="$(sed -n 1p "$STATE_DIR/release.previous" 2>/dev/null || true)"

switch_to() {
  # Never rebuild old code from the new checkout under a previous tag.
  docker image inspect "kinly:$1" >/dev/null || return 1
  KINLY_TAG="$1" "$COMPOSE" up -d --no-build --force-recreate --wait --wait-timeout "$WAIT" app caddy || return 1
  domain=$(KINLY_TAG="$1" "$COMPOSE" exec -T caddy printenv KINLY_DOMAIN) || return 1
  curl -fsS --noproxy '*' --resolve "$domain:443:127.0.0.1" \
    --connect-timeout 4 --max-time 8 --retry 10 --retry-delay 4 --retry-all-errors \
    "https://$domain/healthz" | grep -qx ok
}
check_origin() {
  # A mismatch passes every health check, but the app then rejects all logins.
  config="$(KINLY_TAG="$1" "$COMPOSE" config app caddy)" || return 1
  value() { printf '%s\n' "$config" | sed -n "s/^ *$1: *//p" | tr -d "\"'" | sed -n 1p; }
  origin="$(value BETTER_AUTH_URL)"
  domain="$(value KINLY_DOMAIN)"
  [ "$origin" = "https://$domain" ] && return 0
  echo "BETTER_AUTH_URL in kinly.env is '$origin', but KINLY_DOMAIN in" >&2
  echo "compose.env needs 'https://$domain'. Nothing was changed." >&2
  return 1
}
record() {
  # $1 becomes current, $2 the rollback target.
  printf '%s\n' "$1" > "$STATE_DIR/release.tmp" && mv "$STATE_DIR/release.tmp" "$STATE_DIR/release"
  if [ -n "$2" ]; then printf '%s\n' "$2" > "$STATE_DIR/release.previous"; fi
}

if [ "${1:-}" = "rollback" ]; then
  [ -n "$previous" ] || { echo "No previous release recorded." >&2; exit 1; }
  echo "Rolling back from ${current:-?} to $previous"
  switch_to "$previous"
  record "$previous" "$current"
  echo "Rolled back. If the newer version changed the database, restore the"
  echo "pre-deploy backup (see deploy/DEPLOYMENT.md)."
  exit 0
fi

changes="$(git status --porcelain)"
if [ -n "$changes" ]; then
  echo "Working tree has uncommitted changes; refusing to deploy." >&2
  exit 1
fi
tag="$(git rev-parse --short=12 HEAD)"
check_origin "$tag"
if ! docker image inspect "kinly:$tag" >/dev/null 2>&1; then
  echo "Building kinly:$tag"
  docker build --pull -t "kinly:$tag" .
fi

if [ -n "$current" ]; then
  echo "Pre-deploy backup"
  docker image inspect "kinly:$current" >/dev/null
  KINLY_TAG="$current" "$COMPOSE" run --rm --no-deps backup create "$current"
fi

echo "Starting kinly:$tag"
if switch_to "$tag"; then
  [ "$tag" = "$current" ] || record "$tag" "$current"
  echo "Deployed kinly:$tag"
  exit 0
fi

echo "kinly:$tag did not become healthy. Last log lines:" >&2
KINLY_TAG="$tag" "$COMPOSE" logs --tail 50 app >&2 || true
if [ -n "$current" ]; then
  echo "Rolling back to kinly:$current" >&2
  switch_to "$current"
fi
exit 1
