# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def test_dockerfile_portal_supports_base_path_and_never_takes_secret_key():
    dockerfile = (REPO_ROOT / "docker" / "Dockerfile.portal").read_text(encoding="utf-8")
    assert "ARG VITE_BASE_PATH=" in dockerfile
    assert "ARG VITE_SUPABASE_PUBLISHABLE_KEY=" in dockerfile
    assert "docker/portal-nginx.conf" in dockerfile
    assert "SUPABASE_SECRET_KEY" not in dockerfile


def test_compose_lightsail_publishes_portal_on_localhost_only():
    compose = (REPO_ROOT / "docker" / "compose.lightsail.yml").read_text(encoding="utf-8")
    assert "portal:" in compose
    assert "127.0.0.1:${PORTAL_PUBLISH_PORT:-8095}:80" in compose


def test_deploy_sh_builds_and_restarts_portal_without_secret_key_arg():
    deploy = (REPO_ROOT / "scripts" / "deploy.sh").read_text(encoding="utf-8")
    assert "docker/Dockerfile.portal" in deploy
    assert "VITE_BASE_PATH=${PORTAL_BASE_PATH:-/portal/}" in deploy
    assert "VITE_SUPABASE_PUBLISHABLE_KEY=${SUPABASE_PUBLISHABLE_KEY:-}" in deploy
    assert "VITE_SUPABASE_SECRET_KEY" not in deploy
    assert "mcp portal" in deploy


def test_erp_navbar_and_boot_expose_mcp_portal_link():
    boot_src = (REPO_ROOT / "src" / "orbitnext" / "branding" / "boot.py").read_text(
        encoding="utf-8"
    )
    js_src = (
        REPO_ROOT / "src" / "orbitnext" / "public" / "branding" / "js" / "orbitnext.js"
    ).read_text(encoding="utf-8")

    assert "orbitnext_mcp_portal_url" in boot_src
    assert "orbitnext_mcp_portal" in boot_src
    assert "injectMcpPortalLink" in js_src
    assert "orbit-mcp-portal-link" in js_src
