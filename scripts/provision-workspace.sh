#!/usr/bin/env bash
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: bash scripts/provision-workspace.sh <site-name> [local|prod]"
  echo "Example: bash scripts/provision-workspace.sh sbx-acme.erp.orbitsolution.site prod"
  exit 1
fi

NEW_SITE="$1"
ENV_MODE="${2:-local}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ ! -f .env ]; then
  echo "Error: .env file not found in $REPO_ROOT."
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

if [ "$ENV_MODE" = "local" ]; then
  COMPOSE_FILE="docker/compose.local.yml"
else
  COMPOSE_FILE="${PROD_COMPOSE_FILE:-docker/compose.lightsail.yml}"
fi

COMPOSE_CMD=(docker compose --env-file .env -f docker/compose.base.yml -f "$COMPOSE_FILE")

echo "=== Provisioning isolated OrbitNext Frappe site: $NEW_SITE ==="
"${COMPOSE_CMD[@]}" exec -T backend \
  bench new-site "$NEW_SITE" \
    --mariadb-user-host-login-scope='%' \
    --db-root-username=root \
    --db-root-password="${DB_PASSWORD:?DB_PASSWORD must be set in .env}" \
    --admin-password="${ADMIN_PASSWORD:?ADMIN_PASSWORD must be set in .env}" \
    --install-app erpnext \
    --install-app orbitnext

echo "=== Running migrations & clearing cache for $NEW_SITE ==="
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$NEW_SITE" migrate
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$NEW_SITE" clear-cache

echo "=== Provisioned isolated workspace site: $NEW_SITE ==="
