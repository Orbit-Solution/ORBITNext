# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import asyncio
import sys
from pathlib import Path

import pytest

# Allow importing mcp_server modules directly in pytest without __init__.py files
MCP_DIR = str(Path(__file__).resolve().parent.parent / "mcp_server")
if MCP_DIR not in sys.path:
    sys.path.insert(0, MCP_DIR)

import auth  # noqa: E402
from frappe_client import FrappeAPIError  # noqa: E402


class FakeRedis:
    def __init__(self):
        self.store: dict[str, str] = {}
        self.counters: dict[str, int] = {}

    async def get(self, key: str):
        return self.store.get(key)

    async def setex(self, key: str, _ttl: int, value: str):
        self.store[key] = value

    async def incr(self, key: str) -> int:
        self.counters[key] = self.counters.get(key, 0) + 1
        return self.counters[key]

    async def expire(self, _key: str, _ttl: int):
        return True


def _sample_supabase_row(**overrides) -> dict:
    base = {
        "id": "tok-1",
        "workspace_id": "ws-1",
        "label": "Test Token",
        "mapped_erp_user": "founder@acme.com",
        "allowed_modules": ["accounting", "crm", "customization"],
        "allowed_scopes": ["read", "draft", "customize"],
        "expires_at": "2099-01-01T00:00:00+00:00",
        "revoked_at": None,
        "workspaces": {
            "id": "ws-1",
            "name": "Acme Sandbox",
            "environment": "sandbox",
            "frappe_site_name": "sbx-acme.erp.orbitsolution.site",
            "status": "active",
            "workspace_modules": [
                {"module_key": "accounting", "enabled": True, "access_level": "draft"},
                {"module_key": "crm", "enabled": True, "access_level": "draft"},
                {"module_key": "customization", "enabled": True, "access_level": "customize"},
                {"module_key": "hr", "enabled": False, "access_level": "read"},
            ],
            "subscriptions": {
                "plan": "beta_free",
                "status": "active",
                "monthly_call_limit": 2,
                "allow_production": False,
                "allow_draft_writes": True,
                "allow_customization": True,
            },
        },
    }
    base.update(overrides)
    return base


def test_missing_authorization_header_rejected():
    with pytest.raises(FrappeAPIError, match="Missing Authorization header"):
        asyncio.run(auth.verify_and_meter(None, scope="read"))


def test_supabase_token_valid_and_routes_to_workspace_site(monkeypatch):
    fake_redis = FakeRedis()
    monkeypatch.setattr(auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(auth, "is_supabase_configured", lambda: True)

    async def _mock_lookup(_token_hash: str):
        return _sample_supabase_row()

    monkeypatch.setattr(auth, "lookup_mcp_token", _mock_lookup)

    ent = asyncio.run(
        auth.verify_and_meter("Bearer orb_sbx_validtoken123", scope="read", module_key="accounting")
    )
    assert ent["site_name"] == "sbx-acme.erp.orbitsolution.site"
    assert ent["user"] == "founder@acme.com"
    assert ent["workspace_id"] == "ws-1"


def test_revoked_token_rejected(monkeypatch):
    monkeypatch.setattr(auth, "_get_redis", lambda: FakeRedis())
    monkeypatch.setattr(auth, "is_supabase_configured", lambda: True)

    async def _mock_lookup(_token_hash: str):
        return _sample_supabase_row(revoked_at="2026-01-01T00:00:00+00:00")

    monkeypatch.setattr(auth, "lookup_mcp_token", _mock_lookup)

    with pytest.raises(FrappeAPIError, match="revoked"):
        asyncio.run(auth.verify_and_meter("Bearer orb_sbx_revoked", scope="read"))


def test_expired_token_rejected(monkeypatch):
    monkeypatch.setattr(auth, "_get_redis", lambda: FakeRedis())
    monkeypatch.setattr(auth, "is_supabase_configured", lambda: True)

    async def _mock_lookup(_token_hash: str):
        return _sample_supabase_row(expires_at="2020-01-01T00:00:00+00:00")

    monkeypatch.setattr(auth, "lookup_mcp_token", _mock_lookup)

    with pytest.raises(FrappeAPIError, match="expired"):
        asyncio.run(auth.verify_and_meter("Bearer orb_sbx_expired", scope="read"))


def test_disabled_module_blocked(monkeypatch):
    monkeypatch.setattr(auth, "_get_redis", lambda: FakeRedis())
    monkeypatch.setattr(auth, "is_supabase_configured", lambda: True)

    async def _mock_lookup(_token_hash: str):
        return _sample_supabase_row()

    monkeypatch.setattr(auth, "lookup_mcp_token", _mock_lookup)

    with pytest.raises(FrappeAPIError, match="Module 'hr' is not enabled"):
        asyncio.run(
            auth.verify_and_meter("Bearer orb_sbx_valid", scope="read", module_key="hr")
        )


def test_monthly_quota_enforced(monkeypatch):
    fake_redis = FakeRedis()
    monkeypatch.setattr(auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(auth, "is_supabase_configured", lambda: True)

    async def _mock_lookup(_token_hash: str):
        return _sample_supabase_row()

    monkeypatch.setattr(auth, "lookup_mcp_token", _mock_lookup)

    # Monthly limit in sample row is 2 -> 1st & 2nd succeed, 3rd raises quota error
    asyncio.run(auth.verify_and_meter("Bearer orb_sbx_quota", scope="read", module_key="crm"))
    asyncio.run(auth.verify_and_meter("Bearer orb_sbx_quota", scope="read", module_key="crm"))
    with pytest.raises(FrappeAPIError, match="Monthly OrbitNext MCP quota exceeded"):
        asyncio.run(auth.verify_and_meter("Bearer orb_sbx_quota", scope="read", module_key="crm"))
