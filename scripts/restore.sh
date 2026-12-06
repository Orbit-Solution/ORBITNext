#!/usr/bin/env bash
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: bash scripts/restore.sh <path-to-sql-backup-inside-container> [local|prod]"
  echo "Example: bash scripts/restore.sh sites/frontend/private/backups/20261130_database.sql.gz local"
  exit 1
fi

BACKUP_SQL_PATH="$1"
ENV_MODE="${2:-local}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

load_env() {
  while IFS= read -r line || [ -n "$line" ]; do
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    key="${line%%=*}"
    val="${line#*=}"
    val="${val%\"}"
    val="${val#\"}"
    val="${val%\'}"
    val="${val#\'}"
    export "$key=$val"
  done < .env
}
load_env

if [ "$ENV_MODE" = "local" ]; then
  COMPOSE_FILE="docker/compose.local.yml"
else
  COMPOSE_FILE="docker/compose.prod.yml"
fi

COMPOSE_CMD=(docker compose --env-file .env -f docker/compose.base.yml -f "$COMPOSE_FILE")
SITE="${SITE_NAME:-frontend}"

echo "=== Restoring site $SITE from $BACKUP_SQL_PATH ==="
"${COMPOSE_CMD[@]}" exec -T backend \
  bench --site "$SITE" restore "$BACKUP_SQL_PATH" \
  --mariadb-root-password "${DB_PASSWORD:?DB_PASSWORD must be set in .env}"

echo "=== Running migrate & clearing cache ==="
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" migrate
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" clear-cache
"${COMPOSE_CMD[@]}" restart backend frontend websocket queue-short queue-long scheduler

echo "=== Restore completed successfully ==="
