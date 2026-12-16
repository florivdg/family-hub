#!/bin/sh
# Copies encrypted backups to an rclone remote (e.g. Hetzner Storage Box, S3).
# Only ciphertext leaves the server; the key stays out of the backup dir.
# `copy` never deletes offsite: retention there is the remote's own job.
set -eu
[ -n "${KINLY_OFFSITE_REMOTE:-}" ] || { echo "KINLY_OFFSITE_REMOTE not set, skipping offsite copy."; exit 0; }
exec rclone copy "${KINLY_BACKUP_HOST_DIR:-/var/backups/kinly}" "$KINLY_OFFSITE_REMOTE" \
  --include 'kinly-*.kbak' --immutable --log-level NOTICE
