#!/usr/bin/env bash
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ ! -f .env ]; then
  echo "Error: .env file not found."
  exit 1
fi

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

ENV_MODE="${1:-prod}"
if [ "$ENV_MODE" = "local" ]; then
  COMPOSE_FILE="docker/compose.local.yml"
else
  COMPOSE_FILE="${PROD_COMPOSE_FILE:-docker/compose.lightsail.yml}"
fi

COMPOSE_CMD=(docker compose --env-file .env -f docker/compose.base.yml -f "$COMPOSE_FILE")
SITE="${SITE_NAME:-frontend}"

echo "=== Running Frappe site backup for $SITE ==="
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" backup --with-files

if [ -n "${S3_BACKUP_BUCKET:-}" ]; then
  if command -v aws >/dev/null 2>&1; then
    TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
    TMP_BACKUP_DIR="/tmp/orbitnext-backup-${TIMESTAMP}"
    mkdir -p "$TMP_BACKUP_DIR"
    BACKEND_CID="$("${COMPOSE_CMD[@]}" ps -q backend)"
    docker cp "${BACKEND_CID}:/home/frappe/frappe-bench/sites/${SITE}/private/backups/." "$TMP_BACKUP_DIR/"
    aws s3 sync "$TMP_BACKUP_DIR" "s3://${S3_BACKUP_BUCKET}/${SITE}/" --sse AES256
    rm -rf "$TMP_BACKUP_DIR"
    echo "=== Uploaded backups to s3://${S3_BACKUP_BUCKET}/${SITE}/ ==="
  else
    echo "Warning: S3_BACKUP_BUCKET is set but aws CLI is not installed. Skipping S3 upload."
  fi
fi

echo "=== Backup complete ==="
