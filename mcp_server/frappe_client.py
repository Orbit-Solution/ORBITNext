# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json

import httpx
from config import MCPConfig


class FrappeAPIError(RuntimeError):
    """Clean, user-safe error raised when an OrbitNext backend call fails."""


async def call_frappe_method(
    method: str,
    auth_header: str,
    params: dict | None = None,
    http_method: str = "POST",
    site_name: str | None = None,
) -> dict:
    """Invoke a whitelisted Frappe method on backend:8000 for the target workspace site."""
    url = f"{MCPConfig.BACKEND_URL}/api/method/{method}"
    target_site = site_name or MCPConfig.SITE_NAME

    async def _send(host: str) -> httpx.Response:
        headers = {
            "Authorization": auth_header,
            "Host": host,
            "Accept": "application/json",
        }
        async with httpx.AsyncClient(timeout=MCPConfig.REQUEST_TIMEOUT_SEC) as client:
            if http_method.upper() == "GET":
                return await client.get(url, headers=headers, params=params or {})
            return await client.post(url, headers=headers, json=params or {})

    resp = await _send(target_site)
    # If a sandbox workspace site has not been provisioned yet, fall back to the default ERP site.
    if resp.status_code == 404 and target_site != MCPConfig.SITE_NAME:
        resp = await _send(MCPConfig.SITE_NAME)

    if resp.status_code == 401:
        raise FrappeAPIError(
            "Authentication failed. Please sign in to OrbitNext via OAuth 2.1 or check your token."
        )
    if resp.status_code == 403:
        msg = _extract_frappe_error(resp) or "Permission denied by OrbitNext RBAC or subscription."
        raise FrappeAPIError(msg)
    if resp.status_code >= 400:
        msg = _extract_frappe_error(resp) or f"OrbitNext API error (HTTP {resp.status_code})."
        raise FrappeAPIError(msg)

    data = resp.json()
    return data.get("message", data)


def _extract_frappe_error(resp: httpx.Response) -> str | None:
    try:
        payload = resp.json()
        if "_server_messages" in payload:
            msgs = json.loads(payload["_server_messages"])
            if msgs:
                first = json.loads(msgs[0])
                if isinstance(first, dict) and first.get("message"):
                    return str(first["message"])
        if payload.get("exception"):
            return str(payload["exception"]).split(":")[-1].strip()
    except Exception:
        return None
    return None
