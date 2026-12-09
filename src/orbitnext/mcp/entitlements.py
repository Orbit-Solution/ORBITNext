# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json
import time
from functools import wraps

import frappe
from frappe.utils import get_url, now_datetime

REDACTED_KEYS = {"password", "secret", "token", "api_key", "api_secret", "authorization"}


def _redact(payload):
    if isinstance(payload, dict):
        return {
            k: ("***" if any(s in str(k).lower() for s in REDACTED_KEYS) else _redact(v))
            for k, v in payload.items()
        }
    if isinstance(payload, list):
        return [_redact(item) for item in payload]
    return payload


def _resolve_company(company: str | None = None) -> str | None:
    if company:
        return company
    default_company = frappe.defaults.get_user_default("Company") or frappe.db.get_single_value(
        "Global Defaults", "default_company"
    )
    if default_company:
        return default_company
    companies = frappe.get_all("Company", limit=1, pluck="name")
    return companies[0] if companies else None


@frappe.whitelist()
def get_entitlement(company: str | None = None) -> dict:
    """Return the authenticated user's OrbitNext MCP subscription entitlement."""
    if frappe.session.user == "Guest":
        frappe.throw("Authentication required to access OrbitNext MCP.", frappe.AuthenticationError)

    target_company = _resolve_company(company)
    sub = None
    if target_company and frappe.db.exists("MCP Subscription", target_company):
        sub = frappe.db.get_value(
            "MCP Subscription",
            target_company,
            ["company", "plan", "status", "monthly_call_limit", "allow_draft_writes"],
            as_dict=True,
        )

    if not sub:
        return {
            "user": frappe.session.user,
            "company": target_company,
            "plan": "None",
            "status": "Suspended",
            "active": False,
            "monthly_call_limit": 0,
            "allow_draft_writes": False,
            "site_url": get_url(),
        }

    is_active = sub.status == "Active" and sub.plan != "None"
    return {
        "user": frappe.session.user,
        "company": sub.company,
        "plan": sub.plan,
        "status": sub.status,
        "active": is_active,
        "monthly_call_limit": int(sub.monthly_call_limit or 0),
        "allow_draft_writes": bool(sub.allow_draft_writes) and sub.plan in {"Pro", "Enterprise"},
        "site_url": get_url(),
    }


def enforce_subscription(scope: str = "read", company: str | None = None) -> dict:
    """Validate active subscription & scope before executing any MCP tool."""
    entitlement = get_entitlement(company=company)
    if not entitlement["active"]:
        frappe.throw(
            "Your OrbitNext AI MCP subscription is not active. "
            "Please activate or upgrade your MCP Subscription in OrbitNext.",
            frappe.PermissionError,
        )
    if scope == "draft" and not entitlement["allow_draft_writes"]:
        frappe.throw(
            f"Creating draft documents via MCP requires OrbitNext AI Pro or Enterprise "
            f"(current plan: {entitlement['plan']}).",
            frappe.PermissionError,
        )
    if scope == "customize" and not entitlement["allow_draft_writes"]:
        frappe.throw(
            f"AI ERP customization via MCP requires OrbitNext AI Pro or Enterprise "
            f"(current plan: {entitlement['plan']}).",
            frappe.PermissionError,
        )
    return entitlement


def log_mcp_call(
    tool_name: str,
    scope: str,
    status: str,
    arguments: dict | None = None,
    target_doctype: str | None = None,
    target_name: str | None = None,
    error_message: str | None = None,
    latency_ms: int = 0,
):
    """Append an audit record to MCP Audit Log without breaking tool execution."""
    try:
        doc = frappe.get_doc(
            {
                "doctype": "MCP Audit Log",
                "user": frappe.session.user or "Guest",
                "tool_name": tool_name,
                "scope": scope,
                "status": status,
                "target_doctype": target_doctype,
                "target_name": target_name,
                "arguments_json": json.dumps(_redact(arguments or {}), default=str)[:4000],
                "error_message": (error_message or "")[:500],
                "latency_ms": int(latency_ms),
                "called_at": now_datetime(),
            }
        )
        doc.insert(ignore_permissions=True)
        frappe.db.commit()
    except Exception:
        frappe.log_error(frappe.get_traceback(), "OrbitNext MCP Audit Log Error")


def mcp_tool(tool_name: str, scope: str = "read"):
    """Decorator enforcing subscription, RBAC, and audit logging on Frappe MCP APIs."""

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            started = time.perf_counter()
            company = kwargs.get("company")
            try:
                enforce_subscription(scope=scope, company=company)
                result = fn(*args, **kwargs)
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                target_doctype = result.get("doctype") if isinstance(result, dict) else None
                target_name = result.get("name") if isinstance(result, dict) else None
                log_mcp_call(
                    tool_name=tool_name,
                    scope=scope,
                    status="Success",
                    arguments=kwargs,
                    target_doctype=target_doctype,
                    target_name=target_name,
                    latency_ms=elapsed_ms,
                )
                return result
            except frappe.PermissionError as exc:
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                log_mcp_call(
                    tool_name=tool_name,
                    scope=scope,
                    status="Denied",
                    arguments=kwargs,
                    error_message=str(exc),
                    latency_ms=elapsed_ms,
                )
                raise
            except Exception as exc:
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                log_mcp_call(
                    tool_name=tool_name,
                    scope=scope,
                    status="Error",
                    arguments=kwargs,
                    error_message=str(exc),
                    latency_ms=elapsed_ms,
                )
                raise

        return wrapper

    return decorator
