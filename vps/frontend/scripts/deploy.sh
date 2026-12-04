#!/usr/bin/env bash
# Build and (re)start the frontend. Run on the server from /opt/elshorouk/frontend:  bash scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env ] || { echo "Missing .env — copy .env.example to .env and fill it in."; exit 1; }
docker network inspect elshorouk >/dev/null 2>&1 || docker network create elshorouk

docker compose build
docker compose up -d --remove-orphans
docker image prune -f >/dev/null
docker compose ps
