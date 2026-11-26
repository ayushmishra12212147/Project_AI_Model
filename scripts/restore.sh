#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: ./restore.sh <path-to-backup-folder>"
  exit 1
fi

BACKUP_DIR="$1"
if [ ! -d "$BACKUP_DIR" ]; then
  echo "Error: Directory $BACKUP_DIR does not exist."
  exit 1
fi

echo "[INFO] Restoring from $BACKUP_DIR..."

if [ -f "$BACKUP_DIR/db.dump" ]; then
  echo "[INFO] Restoring database dump..."
  if command -v docker &> /dev/null && docker ps | grep -q companion; then
    cat "$BACKUP_DIR/db.dump" | docker exec -i $(docker ps -q -f name=postgres) pg_restore -U companion -d companion --clean --if-exists
  elif command -v pg_restore &> /dev/null; then
    pg_restore -U companion -d companion --clean --if-exists "$BACKUP_DIR/db.dump"
  fi
fi

if [ -f "$BACKUP_DIR/wwebjs.tar.gz" ]; then
  echo "[INFO] Restoring WhatsApp session..."
  mkdir -p /data
  tar -xzf "$BACKUP_DIR/wwebjs.tar.gz" -C /data
fi

echo "[INFO] Restore completed successfully."
