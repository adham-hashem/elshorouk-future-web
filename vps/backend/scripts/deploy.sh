#!/usr/bin/env bash
# Build and (re)start the backend. Run on the server from /opt/elshorouk/backend:  bash scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "Missing .env — copy .env.example to .env and fill it in."; exit 1; }
docker network inspect elshorouk >/dev/null 2>&1 || docker network create elshorouk

docker compose build
docker compose up -d --remove-orphans
docker image prune -f >/dev/null

echo
docker compose ps
for i in $(seq 1 30); do
  # the aspnet image has no wget/curl, so probe from a throw-away curl container on the shared network
  if docker run --rm --network elshorouk curlimages/curl:8.11.1 -fsS -m 3 http://elshorouk-api:8080/api/health 2>/dev/null | grep -q ok; then echo "API is up ✔"; exit 0; fi
  sleep 2
done
echo "API did not answer yet — see: docker compose logs elshorouk-api"
