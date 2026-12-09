# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

from auth import verify_and_meter
from config import MCPConfig
from fastmcp import FastMCP
from fastmcp.server.dependencies import get_http_headers
from frappe_client import call_frappe_method
from starlette.requests import Request
from starlette.responses import JSONResponse

mcp = FastMCP(
    name="OrbitNext ERP MCP",
    instructions=(
        "OrbitNext ERP AI Assistant. Always respect user permissions. "
        "Write tools only create Draft documents (never submitted automatically); "
        "always share the returned OrbitNext URL so the user can review and submit."
    ),
)


def _current_auth_header() -> str | None:
    headers = get_http_headers(include_all=True) or {}
    return headers.get("authorization") or headers.get("Authorization")


async def _invoke(method: str, scope: str, params: dict | None = None) -> dict:
    auth_header = _current_auth_header()
    await verify_and_meter(auth_header, scope=scope)
    clean_params = {k: v for k, v in (params or {}).items() if v is not None}
    return await call_frappe_method(method, auth_header=auth_header or "", params=clean_params)


# --- Health & OAuth 2.1 Protected Resource Metadata (RFC 9728) ---


@mcp.custom_route("/health", methods=["GET"])
async def health_check(_request: Request) -> JSONResponse:
    return JSONResponse({"status": "ok", "service": "orbitnext-mcp"})


@mcp.custom_route("/.well-known/oauth-protected-resource", methods=["GET"])
async def oauth_protected_resource(_request: Request) -> JSONResponse:
    public = MCPConfig.PUBLIC_URL
    return JSONResponse(
        {
            "resource": f"{public}/mcp",
            "authorization_servers": [public],
            "scopes_supported": ["openid", "all"],
            "bearer_methods_supported": ["header"],
        }
    )


# --- Read-Only Tools (Starter, Pro, Enterprise) ---


@mcp.tool()
async def get_company_kpis(company: str | None = None, days: int = 30) -> dict:
    """Get invoiced revenue, open receivables, and open payables for the past N days."""
    return await _invoke(
        "orbitnext.mcp.finance.get_company_kpis",
        scope="read",
        params={"company": company, "days": days},
    )


@mcp.tool()
async def list_overdue_invoices(company: str | None = None, limit: int = 20) -> dict:
    """List submitted Sales Invoices past their due date with unpaid balances."""
    return await _invoke(
        "orbitnext.mcp.finance.list_overdue_invoices",
        scope="read",
        params={"company": company, "limit": limit},
    )


@mcp.tool()
async def check_stock_balance(
    item_code: str | None = None,
    warehouse: str | None = None,
    low_stock_only: bool = False,
    limit: int = 30,
) -> dict:
    """Check current item stock quantities across warehouses, optionally filtering low stock."""
    return await _invoke(
        "orbitnext.mcp.inventory.check_stock_balance",
        scope="read",
        params={
            "item_code": item_code,
            "warehouse": warehouse,
            "low_stock_only": int(low_stock_only),
            "limit": limit,
        },
    )


@mcp.tool()
async def get_customer_summary(customer: str) -> dict:
    """Get a 360-degree summary of a customer: recent invoices, open orders, and balance."""
    return await _invoke(
        "orbitnext.mcp.crm.get_customer_summary",
        scope="read",
        params={"customer": customer},
    )


@mcp.tool()
async def search_documents(doctype: str, query: str = "", limit: int = 15) -> dict:
    """Search allowed ERPNext DocTypes (Customer, Supplier, Item, Sales Invoice, etc.)."""
    return await _invoke(
        "orbitnext.mcp.crm.search_documents",
        scope="read",
        params={"doctype": doctype, "query": query, "limit": limit},
    )


@mcp.tool()
async def get_pending_approvals(limit: int = 20) -> dict:
    """List Draft Quotations, Purchase Invoices, and Material Requests awaiting human review."""
    return await _invoke(
        "orbitnext.mcp.crm.get_pending_approvals",
        scope="read",
        params={"limit": limit},
    )


# --- Safe Draft-Only Write Tools (Pro & Enterprise Only) ---


@mcp.tool()
async def create_draft_quotation(
    customer: str,
    items: list[dict],
    valid_till: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Quotation (docstatus=0). Each item needs item_code and qty."""
    return await _invoke(
        "orbitnext.mcp.crm.create_draft_quotation",
        scope="draft",
        params={
            "customer": customer,
            "items": items,
            "valid_till": valid_till,
            "company": company,
        },
    )


@mcp.tool()
async def create_draft_purchase_invoice(
    supplier: str,
    items: list[dict],
    bill_no: str | None = None,
    bill_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Purchase Invoice (docstatus=0) for human review & submission."""
    return await _invoke(
        "orbitnext.mcp.finance.create_draft_purchase_invoice",
        scope="draft",
        params={
            "supplier": supplier,
            "items": items,
            "bill_no": bill_no,
            "bill_date": bill_date,
            "company": company,
        },
    )


@mcp.tool()
async def create_draft_material_request(
    items: list[dict],
    material_request_type: str = "Purchase",
    schedule_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Material Request (docstatus=0) for low-stock or requested items."""
    return await _invoke(
        "orbitnext.mcp.inventory.create_draft_material_request",
        scope="draft",
        params={
            "items": items,
            "material_request_type": material_request_type,
            "schedule_date": schedule_date,
            "company": company,
        },
    )


@mcp.tool()
async def create_lead(
    lead_name: str,
    company_name: str | None = None,
    email_id: str | None = None,
    mobile_no: str | None = None,
    source: str | None = None,
) -> dict:
    """Create a new CRM Lead in OrbitNext."""
    return await _invoke(
        "orbitnext.mcp.crm.create_lead",
        scope="draft",
        params={
            "lead_name": lead_name,
            "company_name": company_name,
            "email_id": email_id,
            "mobile_no": mobile_no,
            "source": source,
        },
    )


if __name__ == "__main__":
    mcp.run(
        transport="streamable-http",
        host=MCPConfig.MCP_HOST,
        port=MCPConfig.MCP_PORT,
        path="/mcp",
        stateless_http=True,
    )
