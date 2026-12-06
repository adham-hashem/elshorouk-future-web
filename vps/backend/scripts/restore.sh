#!/usr/bin/env bash
# Restore a backup:  bash scripts/restore.sh backups/db-2026-01-01-0300.sql.gz [backups/uploads-2026-01-01-0300.tar.gz]
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${1:?usage: restore.sh <db-backup.sql.gz> [uploads-backup.tar.gz]}"

read -r -p "This REPLACES the current database. Type 'yes' to continue: " ok
[ "$ok" = "yes" ] || exit 1

gunzip -c "$DB" | docker compose exec -T db psql -U elshorouk -d elshorouk
if [ -n "${2:-}" ]; then
  docker run --rm -v elshorouk_uploads:/data -v "$PWD/$(dirname "$2"):/in:ro" alpine sh -c "rm -rf /data/* && tar xzf /in/$(basename "$2") -C /data"
fi
docker compose restart elshorouk-api
echo "Restore finished."
