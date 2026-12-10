#!/usr/bin/env bash
# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [ ! -f .env ]; then
  echo "=== Creating .env from .env.example ==="
  cp .env.example .env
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

COMPOSE_CMD=(docker compose --env-file .env -f docker/compose.base.yml -f docker/compose.local.yml)
SITE="${SITE_NAME:-frontend}"

echo "=== Building OrbitNext Docker images (app + mcp + portal) ==="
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
  --build-arg "VITE_MCP_PUBLIC_URL=http://localhost:${MCP_PUBLISH_PORT:-8090}/mcp" \
  --build-arg "VITE_BASE_PATH=${PORTAL_BASE_PATH:-/}" \
  -f docker/Dockerfile.portal \
  -t "${ORBITNEXT_PORTAL_IMAGE:-orbitnext/portal}:${ORBITNEXT_TAG:-latest}" .

echo "=== Starting OrbitNext local stack ==="
"${COMPOSE_CMD[@]}" up -d

echo "=== Waiting for site initialization ($SITE) ==="
CREATE_SITE_CID="$("${COMPOSE_CMD[@]}" ps -a -q create-site)"
if [ -n "$CREATE_SITE_CID" ]; then
  docker wait "$CREATE_SITE_CID" >/dev/null
  "${COMPOSE_CMD[@]}" logs create-site
fi

echo "=== Ensuring asset symlink, migrating app name, and running migrations ==="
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
"${COMPOSE_CMD[@]}" restart backend frontend websocket queue-short queue-long scheduler mcp portal

echo "=== OrbitNext is ready at http://localhost:${HTTP_PUBLISH_PORT:-8080} (MCP: http://localhost:${MCP_PUBLISH_PORT:-8090}/mcp | Portal: http://localhost:${PORTAL_PUBLISH_PORT:-8095}) ==="
"${COMPOSE_CMD[@]}" ps
