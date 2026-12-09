# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import hashlib
import json
from datetime import datetime, timezone
from typing import Any

try:
    import redis.asyncio as aioredis
except ImportError:
    aioredis = None

from config import MCPConfig
from frappe_client import FrappeAPIError, call_frappe_method
from supabase_client import is_supabase_configured, lookup_mcp_token

_redis_client: Any = None


def _get_redis() -> Any:
    global _redis_client
    if aioredis is None:
        return None
    if _redis_client is None:
        try:
            _redis_client = aioredis.from_url(
                MCPConfig.REDIS_CACHE_URL, decode_responses=True
            )
        except Exception:
            return None
    return _redis_client


def sha256_hex(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _is_orbit_portal_token(auth_header: str) -> bool:
    if not auth_header.startswith("Bearer "):
        return False
    token = auth_header[7:].strip()
    return token.startswith("orb_sbx_") or token.startswith("orb_live_")


async def _resolve_supabase_entitlement(auth_header: str) -> dict:
    raw_token = auth_header[7:].strip()
    token_hash = sha256_hex(raw_token)
    row = await lookup_mcp_token(token_hash)
    if not row:
        raise FrappeAPIError("Invalid or unknown OrbitNext MCP token.")

    if row.get("revoked_at"):
        raise FrappeAPIError("This OrbitNext MCP token has been revoked.")

    expires_at = row.get("expires_at")
    if expires_at:
        exp_dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
        if exp_dt <= datetime.now(timezone.utc):
            raise FrappeAPIError("This OrbitNext MCP token has expired. Rotate it in the Portal.")

    workspace = row.get("workspaces") or {}
    if workspace.get("status") != "active":
        raise FrappeAPIError(
            f"Workspace '{workspace.get('name', '')}' is not active "
            f"(status: {workspace.get('status', 'unknown')})."
        )

    sub_raw = workspace.get("subscriptions")
    sub = sub_raw[0] if isinstance(sub_raw, list) and sub_raw else (sub_raw or {})
    if sub.get("status") != "active":
        raise FrappeAPIError(
            "Your OrbitNext MCP subscription is not active. Please update billing in the Portal."
        )

    if workspace.get("environment") == "production" and not sub.get("allow_production"):
        raise FrappeAPIError(
            "Production workspace access requires an OrbitNext Starter, Pro, or Enterprise plan."
        )

    enabled_modules = [
        m["module_key"]
        for m in (workspace.get("workspace_modules") or [])
        if m.get("enabled")
    ]
    token_modules = row.get("allowed_modules") or []
    effective_modules = (
        [m for m in enabled_modules if m in token_modules]
        if token_modules
        else enabled_modules
    )

    return {
        "source": "supabase",
        "token_id": row.get("id"),
        "workspace_id": workspace.get("id"),
        "site_name": workspace.get("frappe_site_name") or MCPConfig.SITE_NAME,
        "environment": workspace.get("environment", "sandbox"),
        "user": row.get("mapped_erp_user", "unknown"),
        "company": workspace.get("name"),
        "plan": sub.get("plan", "beta_free"),
        "active": True,
        "monthly_call_limit": int(sub.get("monthly_call_limit") or 0),
        "allow_draft_writes": bool(sub.get("allow_draft_writes")),
        "allow_customization": bool(sub.get("allow_customization")),
        "allowed_modules": effective_modules,
        "allowed_scopes": row.get("allowed_scopes") or ["read"],
    }


async def verify_and_meter(
    auth_header: str | None,
    scope: str = "read",
    module_key: str | None = None,
) -> dict:
    """Validate token, check subscription/module/scope, and meter Redis quota."""
    if not auth_header or not (
        auth_header.startswith("Bearer ") or auth_header.startswith("token ")
    ):
        raise FrappeAPIError(
            "Missing Authorization header. Authenticate via OrbitNext MCP token "
            "('Bearer orb_...'), OAuth 2.1 Bearer token, or Frappe 'token <key>:<secret>'."
        )

    r = _get_redis()
    cache_key = f"orbitnext:mcp:ent:{sha256_hex(auth_header)[:24]}"
    entitlement = None

    if r is not None:
        try:
            cached = await r.get(cache_key)
            if cached:
                entitlement = json.loads(cached)
        except Exception:
            entitlement = None

    if entitlement is None:
        if _is_orbit_portal_token(auth_header) and is_supabase_configured():
            entitlement = await _resolve_supabase_entitlement(auth_header)
        else:
            entitlement = await call_frappe_method(
                "orbitnext.mcp.entitlements.get_entitlement",
                auth_header=auth_header,
                http_method="GET",
            )
            entitlement.setdefault("site_name", MCPConfig.SITE_NAME)
            entitlement.setdefault("environment", "sandbox")
            entitlement.setdefault("allow_customization", entitlement.get("allow_draft_writes"))

        if r is not None:
            try:
                await r.setex(
                    cache_key,
                    MCPConfig.ENTITLEMENT_CACHE_TTL,
                    json.dumps(entitlement),
                )
            except Exception:
                pass

    if not entitlement.get("active"):
        raise FrappeAPIError(
            "Your OrbitNext AI MCP subscription is not active. "
            "Please activate or upgrade your plan in OrbitNext."
        )

    allowed_scopes = entitlement.get("allowed_scopes")
    if allowed_scopes is not None and scope not in allowed_scopes:
        raise FrappeAPIError(
            f"This MCP token does not include the '{scope}' scope. "
            "Generate a new token with the required scope in the OrbitNext Portal."
        )

    if scope == "draft" and not entitlement.get("allow_draft_writes"):
        raise FrappeAPIError(
            f"Draft creation requires OrbitNext AI Pro or Enterprise "
            f"(current plan: {entitlement.get('plan', 'None')})."
        )

    if scope == "customize" and not entitlement.get("allow_customization"):
        raise FrappeAPIError(
            "AI ERP customization is not enabled for your current plan or environment."
        )

    allowed_modules = entitlement.get("allowed_modules")
    if module_key and allowed_modules is not None and module_key not in allowed_modules:
        raise FrappeAPIError(
            f"Module '{module_key}' is not enabled for this workspace or token. "
            "Enable it under ERP Module Management in the OrbitNext Portal."
        )

    await _enforce_rate_and_quota(r, entitlement)
    return entitlement


async def _enforce_rate_and_quota(r: Any, entitlement: dict) -> None:
    if r is None:
        return
    now = datetime.now(timezone.utc)
    user = entitlement.get("user", "unknown")
    tenant = entitlement.get("workspace_id") or entitlement.get("company") or "default"
    monthly_limit = int(entitlement.get("monthly_call_limit") or 0)

    try:
        rl_key = f"orbitnext:mcp:rl:{user}:{now.strftime('%Y%m%d%H%M')}"
        rl_count = await r.incr(rl_key)
        if rl_count == 1:
            await r.expire(rl_key, 90)
        if rl_count > MCPConfig.RATE_LIMIT_PER_MIN:
            raise FrappeAPIError(
                f"Rate limit exceeded ({MCPConfig.RATE_LIMIT_PER_MIN} calls/min). "
                "Please wait a moment and try again."
            )

        if monthly_limit > 0:
            quota_key = f"orbitnext:mcp:quota:{tenant}:{now.strftime('%Y%m')}"
            used = await r.incr(quota_key)
            if used == 1:
                await r.expire(quota_key, 35 * 86400)
            if used > monthly_limit:
                raise FrappeAPIError(
                    f"Monthly OrbitNext MCP quota exceeded ({monthly_limit} calls/month). "
                    "Upgrade your OrbitNext subscription for higher limits."
                )
    except FrappeAPIError:
        raise
    except Exception:
        return
