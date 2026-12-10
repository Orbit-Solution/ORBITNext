#!/usr/bin/env bash
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ ! -f .env ]; then
  echo "Error: .env file not found in $REPO_ROOT. Copy .env.example to .env and configure production secrets first."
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

PROD_COMPOSE_FILE="${PROD_COMPOSE_FILE:-docker/compose.lightsail.yml}"
COMPOSE_CMD=(docker compose --env-file .env -f docker/compose.base.yml -f "$PROD_COMPOSE_FILE")
SITE="${SITE_NAME:?SITE_NAME must be set in .env}"

echo "=== 1. Pre-deploy database & files backup ==="
if [ -n "$("${COMPOSE_CMD[@]}" ps -q --status running backend 2>/dev/null || true)" ]; then
  bash scripts/backup.sh prod
else
  echo "Backend container is not currently running (first-time cutover); skipping pre-deploy backup."
fi

echo "=== 2. Building OrbitNext production Docker images (app + mcp + portal) ==="
docker build \
  --build-arg "ERPNEXT_VERSION=${ERPNEXT_VERSION:-v16.55.0}" \
  -f docker/Dockerfile \
  -t "${ORBITNEXT_IMAGE:-orbitnext/app}:${ORBITNEXT_TAG:-latest}" .

docker build \
  -f docker/Dockerfile.mcp \
  -t "${ORBITNEXT_MCP_IMAGE:-orbitnext/mcp}:${ORBITNEXT_TAG:-latest}" .

docker build \
  --build-arg "VITE_SUPABASE_URL=${SUPABASE_URL:-}" \
  --build-arg "VITE_SUPABASE_PUBLISHABLE_KEY=${SUPABASE_PUBLISHABLE_KEY:-}" \
  --build-arg "VITE_MCP_PUBLIC_URL=${ORBITNEXT_PUBLIC_URL:-https://erp.orbitsolution.site}/mcp" \
  --build-arg "VITE_BASE_PATH=${PORTAL_BASE_PATH:-/portal/}" \
  -f docker/Dockerfile.portal \
  -t "${ORBITNEXT_PORTAL_IMAGE:-orbitnext/portal}:${ORBITNEXT_TAG:-latest}" .

echo "=== 3. Ensuring full stack is up and updating application containers ==="
"${COMPOSE_CMD[@]}" up -d
"${COMPOSE_CMD[@]}" up -d --force-recreate \
  backend frontend websocket queue-short queue-long scheduler mcp portal

echo "=== 4. Refreshing OrbitNext assets & running migrations ==="
"${COMPOSE_CMD[@]}" exec -T frontend \
  ln -sfnT \
  /home/frappe/frappe-bench/apps/orbitnext/src/orbitnext/public \
  /home/frappe/frappe-bench/sites/assets/orbitnext

"${COMPOSE_CMD[@]}" exec -T backend \
  bench --site "$SITE" remove-from-installed-apps orbiterpnext_branding || true

if ! "${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" list-apps | grep -qx "orbitnext"; then
  "${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" mariadb -e \
    "DELETE FROM \`tabModule Def\` WHERE app_name = 'orbiterpnext_branding';" || true
  "${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" install-app --force orbitnext
fi

"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" migrate
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" clear-cache
"${COMPOSE_CMD[@]}" exec -T backend bench --site "$SITE" clear-website-cache

echo "=== 5. Restarting application services ==="
"${COMPOSE_CMD[@]}" restart backend frontend websocket queue-short queue-long scheduler mcp portal

echo "=== 6. Deployment status ==="
"${COMPOSE_CMD[@]}" ps
echo "=== OrbitNext production deployment completed successfully ==="
