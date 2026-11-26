#!/usr/bin/env bash
set -euo pipefail

echo "[INFO] Pulling latest code..."
git pull origin main || git pull

echo "[INFO] Building and deploying docker containers..."
docker compose build
docker compose up -d

echo "[INFO] Pruning dangling images..."
docker image prune -f

echo "[INFO] Deployment complete. Check status with: docker compose logs -f app"
