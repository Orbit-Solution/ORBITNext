# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

from datetime import datetime, timezone

import httpx
from config import MCPConfig


def is_supabase_configured() -> bool:
    return bool(MCPConfig.SUPABASE_URL and MCPConfig.SUPABASE_SECRET_KEY)


def _headers() -> dict[str, str]:
    return {
        "apikey": MCPConfig.SUPABASE_SECRET_KEY,
        "Authorization": f"Bearer {MCPConfig.SUPABASE_SECRET_KEY}",
        "Content-Type": "application/json",
    }


async def lookup_mcp_token(token_hash: str) -> dict | None:
    """Fetch token + workspace + enabled modules + subscription from Supabase."""
    if not is_supabase_configured():
        return None

    url = f"{MCPConfig.SUPABASE_URL}/rest/v1/mcp_tokens"
    params = {
        "token_hash": f"eq.{token_hash}",
        "select": (
            "id,workspace_id,label,mapped_erp_user,allowed_modules,allowed_scopes,"
            "expires_at,revoked_at,"
            "workspaces(id,name,environment,frappe_site_name,status,"
            "workspace_modules(module_key,enabled,access_level),"
            "subscriptions(plan,status,monthly_call_limit,allow_production,"
            "allow_draft_writes,allow_customization))"
        ),
        "limit": "1",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(url, headers=_headers(), params=params)
        if resp.status_code != 200:
            return None
        rows = resp.json()
        return rows[0] if rows else None


async def record_usage_log(
    workspace_id: str,
    token_id: str | None,
    tool_name: str,
    module_key: str,
    scope: str,
    status: str,
    latency_ms: int = 0,
    error_message: str | None = None,
) -> None:
    """Record an MCP tool execution in Supabase public.mcp_usage_logs (best-effort)."""
    if not is_supabase_configured() or not workspace_id:
        return

    payload = {
        "workspace_id": workspace_id,
        "token_id": token_id,
        "tool_name": tool_name,
        "module_key": module_key,
        "scope": scope,
        "status": status,
        "latency_ms": int(latency_ms),
        "error_message": (error_message or "")[:500] or None,
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.post(
                f"{MCPConfig.SUPABASE_URL}/rest/v1/mcp_usage_logs",
                headers=_headers(),
                json=payload,
            )
            if token_id:
                await client.patch(
                    f"{MCPConfig.SUPABASE_URL}/rest/v1/mcp_tokens",
                    headers=_headers(),
                    params={"id": f"eq.{token_id}"},
                    json={"last_used_at": datetime.now(timezone.utc).isoformat()},
                )
    except Exception:
        return
