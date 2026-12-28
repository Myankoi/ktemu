#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "[1/3] Pulling latest main..."
git fetch origin main
git checkout main
git pull --ff-only origin main

echo "[2/3] Rebuilding and restarting production containers..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build

echo "[3/3] Checking container health..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps

echo "Deploy complete. Verify: curl -fsS https://${DOMAIN:-ktemu.app}/api/health"
