#!/usr/bin/env bash
# One-time server preparation for a fresh Ubuntu/Debian VPS (run as root):
#   bash setup-vps.sh
set -euo pipefail

echo "==> Updating packages"
apt-get update -y && apt-get upgrade -y
apt-get install -y ca-certificates curl ufw git unzip

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Installing Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "==> Firewall (SSH + HTTP + HTTPS only)"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "==> 1 GB swap (helps the Next.js build on small VPS plans)"
if ! swapon --show | grep -q swapfile; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

docker network inspect elshorouk >/dev/null 2>&1 || docker network create elshorouk

echo "Done. Next: clone the backend / frontend / proxy folders under /opt/elshorouk, create each .env, then run each deploy (see README)"
