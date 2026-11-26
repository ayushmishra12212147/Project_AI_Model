#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/opt/companion/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
DATE=$(date +%Y%m%d_%H%M%S)
TARGET_DIR="${BACKUP_DIR}/${DATE}"

mkdir -p "${TARGET_DIR}"

echo "[INFO] Starting backup at ${DATE}..."

# Database dump from docker container or direct postgres
if command -v docker &> /dev/null && docker ps | grep -q companion; then
  echo "[INFO] Dumping postgres database from docker..."
  docker exec -t $(docker ps -q -f name=postgres) pg_dump -U companion -F c companion > "${TARGET_DIR}/db.dump"
elif command -v pg_dump &> /dev/null; then
  echo "[INFO] Dumping postgres database directly..."
  pg_dump -U companion -F c companion > "${TARGET_DIR}/db.dump"
else
  echo "[WARN] pg_dump or docker postgres not available. Skipping DB dump."
fi

# Archive WhatsApp session data
if [ -d "/data/wwebjs" ]; then
  echo "[INFO] Archiving WhatsApp data..."
  tar -czf "${TARGET_DIR}/wwebjs.tar.gz" -C /data wwebjs
elif [ -d "./data/wwebjs" ]; then
  echo "[INFO] Archiving local WhatsApp data..."
  tar -czf "${TARGET_DIR}/wwebjs.tar.gz" -C ./data wwebjs
fi

# Cleanup old backups
echo "[INFO] Cleaning backups older than ${BACKUP_RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_RETENTION_DAYS}" -exec rm -rf {} +

echo "[INFO] Backup complete at ${TARGET_DIR}."
