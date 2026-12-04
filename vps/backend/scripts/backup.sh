#!/usr/bin/env bash
# Daily backup of the database + uploaded files into ./backups (keeps the last 14 days).
# Add to cron:   0 3 * * *  cd /opt/elshorouk/backend && bash scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
STAMP=$(date +%F-%H%M)

docker compose exec -T db pg_dump -U elshorouk -d elshorouk --clean --if-exists | gzip > "backups/db-$STAMP.sql.gz"
docker run --rm -v elshorouk_uploads:/data:ro -v "$PWD/backups:/out" alpine tar czf "/out/uploads-$STAMP.tar.gz" -C /data .

find backups -type f \( -name 'db-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +14 -delete
echo "$(date -Is) backup ok: $STAMP"
