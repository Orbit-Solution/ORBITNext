# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import hashlib
import json
from datetime import datetime, timezone

import redis.asyncio as aioredis
from config import MCPConfig
from frappe_client import FrappeAPIError, call_frappe_method

_redis_client: aioredis.Redis | None = None


def _get_redis() -> aioredis.Redis | None:
    global _redis_client
    if _redis_client is None:
        try:
            _redis_client = aioredis.from_url(
                MCPConfig.REDIS_CACHE_URL, decode_responses=True
            )
        except Exception:
            return None
    return _redis_client


def _token_hash(auth_header: str) -> str:
    return hashlib.sha256(auth_header.encode("utf-8")).hexdigest()[:24]


async def verify_and_meter(auth_header: str | None, scope: str = "read") -> dict:
    """Validate token, check OrbitNext subscription & scope, and meter Redis quota."""
    if not auth_header or not (
        auth_header.startswith("Bearer ") or auth_header.startswith("token ")
    ):
        raise FrappeAPIError(
            "Missing Authorization header. Authenticate via OAuth 2.1 Bearer token "
            "or Frappe 'token <api_key>:<api_secret>'."
        )

    r = _get_redis()
    cache_key = f"orbitnext:mcp:ent:{_token_hash(auth_header)}"
    entitlement = None

    if r is not None:
        try:
            cached = await r.get(cache_key)
            if cached:
                entitlement = json.loads(cached)
        except Exception:
            entitlement = None

    if entitlement is None:
        entitlement = await call_frappe_method(
            "orbitnext.mcp.entitlements.get_entitlement",
            auth_header=auth_header,
            http_method="GET",
        )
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
            "Please activate or upgrade your plan in OrbitNext -> MCP Subscription."
        )

    if scope == "draft" and not entitlement.get("allow_draft_writes"):
        raise FrappeAPIError(
            f"Draft creation requires OrbitNext AI Pro or Enterprise "
            f"(current plan: {entitlement.get('plan', 'None')})."
        )

    await _enforce_rate_and_quota(r, entitlement)
    return entitlement


async def _enforce_rate_and_quota(r: aioredis.Redis | None, entitlement: dict) -> None:
    if r is None:
        return
    now = datetime.now(timezone.utc)
    user = entitlement.get("user", "unknown")
    company = entitlement.get("company") or "default"
    monthly_limit = int(entitlement.get("monthly_call_limit") or 0)

    try:
        # Per-minute rate limit per user
        rl_key = f"orbitnext:mcp:rl:{user}:{now.strftime('%Y%m%d%H%M')}"
        rl_count = await r.incr(rl_key)
        if rl_count == 1:
            await r.expire(rl_key, 90)
        if rl_count > MCPConfig.RATE_LIMIT_PER_MIN:
            raise FrappeAPIError(
                f"Rate limit exceeded ({MCPConfig.RATE_LIMIT_PER_MIN} calls/min). "
                "Please wait a moment and try again."
            )

        # Monthly company quota (0 = unlimited for Enterprise)
        if monthly_limit > 0:
            quota_key = f"orbitnext:mcp:quota:{company}:{now.strftime('%Y%m')}"
            used = await r.incr(quota_key)
            if used == 1:
                await r.expire(quota_key, 35 * 86400)
            if used > monthly_limit:
                raise FrappeAPIError(
                    f"Monthly OrbitNext MCP quota exceeded ({monthly_limit} calls/month). "
                    "Upgrade to OrbitNext AI Pro or Enterprise for higher limits."
                )
    except FrappeAPIError:
        raise
    except Exception:
        # Fail open on transient Redis issues; Frappe backend still enforces RBAC & subscription.
        return
